---
name: supply-chain-auditor
description: Audit a repository for supply chain security risks. Use when the user asks to audit supply chain security, check dependency pinning, review GitHub Actions security, or harden CI/CD. Activate for partial matches like "are my deps pinned?" or "is my CI safe?".
---

# Supply Chain Security Auditor

## Phase 1: Repo Detection

Detect repository characteristics using Glob and Grep. Record which categories apply — skip inapplicable checks silently.

| Signal file(s) | Category flag |
| --- | --- |
| `package.json` | `js` |
| `pnpm-lock.yaml` OR `pnpm-workspace.yaml` | `js-pnpm` |
| `yarn.lock` | `js-yarn` |
| `package-lock.json` | `js-npm` |
| `bun.lock` OR `bun.lockb` | `js-bun` |
| `pyproject.toml` OR `requirements.txt` OR `setup.py` | `python` |
| `uv.lock` OR `[tool.uv]` in `pyproject.toml` | `python-uv` |
| `Cargo.toml` | `rust` |
| `go.mod` | `go` |
| `.github/workflows/*.yml` or `.github/workflows/*.yaml` | `github-actions` |
| `.github/dependabot.yml` | `dependabot` |
| `renovate.json` OR `renovate.json5` OR `.renovaterc` OR `.renovaterc.json` OR `renovate` key in `package.json` | `renovate` |
| `Dockerfile` OR `docker-compose.yml` OR `docker-compose.yaml` | `docker` |

**Fallback:** If `dependabot` not detected, run `gh pr list --author 'app/dependabot' --state all --limit 1` — if results, set `dependabot-pr-only`. Same for `renovate` with `--author 'app/renovate'` → `renovate-pr-only`.

## Phase 2: Audit Checks

This skill **only reports findings**. Do not modify files, create branches, commit, or open a pull request. Every finding includes a concrete suggested fix for the user to apply.

Severity levels: **CRITICAL** (actively exploitable) · **HIGH** (one step from exploitation) · **MEDIUM** (defense-in-depth gap) · **LOW** (best practice missing) · **PASS** (no issue)

### Trusted Sources

An unpinned dependency from a trusted source is still a finding, but it is capped at **MEDIUM**. Apply this cap to checks 1.1, 1.3, 1.5 and 3.1 wherever they would otherwise report **CRITICAL** or **HIGH**, and label the finding `trusted source`. Findings already at MEDIUM or below are unchanged.

A source is trusted only if it is one of:

- **First-party** — published by the owner of the audited repository (`gh repo view --json owner -q .owner.login`): actions and reusable workflows under `{owner}/`, npm packages in the owner's scope (`@{owner}/`), container images in the owner's namespace (e.g. `ghcr.io/{owner}/`), Go modules under `github.com/{owner}/`.
- **Platform-official** — maintained by the platform itself:
  - GitHub Actions under `actions/` and `github/`.
  - Docker Official Images (no namespace, or `library/`, e.g. `node`, `python`, `docker.io/library/alpine`).
  - The language's or package manager's own tooling, e.g. `npm`, `corepack`, `pnpm`, `yarn`, `pip`, `setuptools`, `wheel`, `uv`, `golang.org/x/*`.

Popularity, a verified badge, or a well-known vendor name does not make a source trusted. When in doubt, treat it as untrusted. The cap never applies to piped installs (`curl ... | sh`), dangerous workflow triggers (1.2), or lockfile bypass (1.4).

---

### Category 1: CI Issues

#### 1.1: GitHub Actions SHA Pinning

**Applies to:** `github-actions`

Search `.github/workflows/*.yml`, `.github/workflows/*.yaml`, and `.github/actions/*/action.yml` for `uses:` directives.
- **PASS:** 40-char hex SHA (e.g., `actions/checkout@a5ac7e51b41094c92402da3b24376905380afc29 # v4`)
- **PASS:** Local actions (`./.github/actions/...`)
- **CRITICAL:** Tag or branch reference from an untrusted source (e.g., `some-org/action@main`)
- **MEDIUM:** Tag or branch reference from a trusted source (e.g., `actions/checkout@v4`)

Trusted actions should still be pinned — no namespace is immune to compromise — but the finding is lower priority.

#### 1.2: Dangerous Workflow Triggers

**Applies to:** `github-actions`

1. **`pull_request_target`** — **CRITICAL** if workflow checks out PR head (`ref: ${{ github.event.pull_request.head.sha }}` or `ref: ${{ github.head_ref }}`), **HIGH** otherwise.
2. **`issue_comment`** — **HIGH** if no `author_association` permission check found.
3. **`workflow_run`** — **MEDIUM** if it processes artifacts without validation.
4. **`workflow_dispatch`** with `${{ github.event.inputs.* }}` interpolated in `run:` steps — **MEDIUM** (command injection).

#### 1.3: Docker Image Pinning

**Applies to:** `docker`

Check `Dockerfile` and `docker-compose.yml`/`docker-compose.yaml`:
- `FROM image:latest` — **HIGH** (**MEDIUM** for a trusted source)
- `FROM image:tag` without `@sha256:` digest — **MEDIUM**
- `FROM image@sha256:...` — **PASS**

#### 1.4: CI Lock File Usage

**Applies to:** `github-actions` AND (`js` OR `python` OR `rust`)

Scan all `.github/workflows/*.yml` and `.github/workflows/*.yaml` `run:` steps for dependency install commands that bypass lockfiles:

- `npm install` or `npm i` without using `ci` sub-command — **HIGH**. Fix: replace with `npm ci`.
- `yarn install` (Yarn v1 / Classic) without `--frozen-lockfile` — **HIGH**. Fix: add `--frozen-lockfile`. Note: Yarn v2+ (Berry) defaults to immutable installs in CI via `enableImmutableInstalls`, so `yarn install` without `--immutable` is **PASS** when using Yarn v2+.
- `pnpm install` without `--frozen-lockfile` — **PASS**. pnpm defaults to `--frozen-lockfile` when the `CI` environment variable is set (as in GitHub Actions). Adding the flag explicitly is acceptable for clarity but not required.
- `bun install` or `bun i` without using `ci` sub-command — **HIGH**. Fix: replace with `bun ci`.
- `uv sync` without `--frozen` — **MEDIUM**. Fix: add `--frozen`.
- `cargo install` without `--locked` — **MEDIUM**. Fix: add `--locked`.

#### 1.5: Unpinned Dependencies in CI Commands

**Applies to:** `github-actions`

Scan `run:` steps in workflow files for commands that pull and execute unpinned packages at CI time. Each **HIGH** below is **MEDIUM** when the package comes from a trusted source:

- `npx <package>@latest` or `npx <package>` without version pin — **HIGH**. Fix: pin exact version (e.g., `npx package@1.2.3`). Recommend adding the tool as a `devDependency` and running via lockfile instead, since pinning the tool version does not pin its transitive dependencies.
- `bunx <package>@latest` or `bunx <package>` without version pin — **HIGH**. Fix: pin exact version (e.g., `bunx package@1.2.3`). Recommend adding the tool as a `devDependency` and running via lockfile instead, since pinning the tool version does not pin its transitive dependencies.
- `pip install <package>` without `==` version pin in a `run:` step — **HIGH**. Fix: pin with `==` (e.g., `pip install package==1.2.3`). Recommend adding to `requirements.txt` with hashes (`--require-hashes`) or using `uv` with a lockfile, since pinning does not pin transitive dependencies.
- `npm install -g <package>` without version pin — **HIGH**. Fix: pin exact version (e.g., `npm install -g package@1.2.3`).
- `go install <package>@latest` — **HIGH**. Fix: pin to an exact version (e.g., `go install package@v1.2.3`). Treat bare `go install <package>` (no `@version` suffix) as a finding only when it runs outside the repo module context; in module-aware mode a bare `go install` resolves from the current module's `go.mod`/`go.sum` and is not unpinned. Note: `go install` always builds from source with the module's `go.sum`, so transitive dependencies are already verified.
- `curl ... | sh` or `wget ... | sh` (piped installs) — **CRITICAL**. Fix: replace with a package manager, or at minimum download to a file, verify a checksum, then execute.

---

### Category 2: Automatic Dependency Updates

#### 2.1: Dependabot Cooldown ([docs](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#cooldown-))

**Applies to:** `dependabot` OR `dependabot-pr-only`

If `dependabot-pr-only`: **HIGH** — no config file found, recommend creating `.github/dependabot.yml` with [`cooldown`](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#cooldown-) setting.

If `dependabot`: check each `updates` entry for [`cooldown.default-days`](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#cooldown-). **HIGH** if missing, **MEDIUM** if < 3 days.

#### 2.2: Renovate Minimum Release Age

**Applies to:** `renovate` OR `renovate-pr-only`

If `renovate-pr-only`: **HIGH** — no config file found, recommend creating `renovate.json` with [`minimumReleaseAge`](https://docs.renovatebot.com/configuration-options/#minimumreleaseage) and [`helpers:pinGitHubActionDigests`](https://docs.renovatebot.com/presets-helpers/#helperspingithubactiondigests) preset.

If `renovate`: check config files for:
1. **[`minimumReleaseAge`](https://docs.renovatebot.com/configuration-options/#minimumreleaseage)** (top-level or in `packageRules`) — **HIGH** if missing, **MEDIUM** if < 3 days.
2. **[`helpers:pinGitHubActionDigests`](https://docs.renovatebot.com/presets-helpers/#helperspingithubactiondigests)** in `extends` — **MEDIUM** if missing (when `github-actions` also detected).

---

### Category 3: Dev Dependency Install

#### 3.1: Dependency Version Pinning

**Applies to:** all repo types with dependencies

**Exception — downgrade to PASS** when **both**: (1) a lockfile is committed, AND (2) a minimum release age / cooldown is configured (Dependabot [`cooldown`](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#cooldown-), Renovate [`minimumReleaseAge`](https://docs.renovatebot.com/configuration-options/#minimumreleaseage), pnpm [`minimumReleaseAge`](https://pnpm.io/settings#minimumreleaseage), or uv [`exclude-newer`](https://docs.astral.sh/uv/reference/settings/#exclude-newer)). If only one condition is met, flag as normal.

Dependencies from a trusted source are **MEDIUM** wherever a **HIGH** is listed below.

**JS** — check all `package.json` files (root + workspace packages). Flag `^`, `~`, `>=`, `>`, `*`, `latest` in `dependencies` (HIGH) and `devDependencies` (MEDIUM). Do NOT flag `workspace:*`/`workspace:^`/`workspace:~` references.

**Python** — check `pyproject.toml`, `requirements.txt`, `setup.py`, `setup.cfg`. Flag anything without `==` pin. HIGH.

**Rust** — check `Cargo.toml`. Flag deps without `=` prefix or using `*`. MEDIUM if `Cargo.lock` committed, HIGH if not.

**Go** — flag if `go.sum` not committed. HIGH.

#### 3.2: pnpm Supply Chain Protections

**Applies to:** `js-pnpm`

Check `pnpm-workspace.yaml`:
1. **[`minimumReleaseAge`](https://pnpm.io/settings#minimumreleaseage)** — recommended `3` or `7` days. **HIGH** if missing.
2. **[`blockExoticSubdeps`](https://pnpm.io/settings#blockexoticsubdeps)** — **MEDIUM** if missing.

#### 3.3: uv Supply Chain Protections

**Applies to:** `python-uv`

Check `pyproject.toml` `[tool.uv]` and `uv.toml` for **[`exclude-newer`](https://docs.astral.sh/uv/reference/settings/#exclude-newer)** (RFC 3339 datetime). **MEDIUM** if missing. **LOW** if present but older than 90 days.

## Phase 3: Output Format

Produce a markdown report in the conversation. Do not write it to a file unless the user asks.

- Header: repo name, date, detected ecosystems
- Summary table: severity counts (CRITICAL/HIGH/MEDIUM/LOW/PASS)
- **Category 1 — CI Issues**, **Category 2 — Automatic Dependency Updates**, **Category 3 — Dev Dependency Install:** findings grouped by severity, each with: file path (line N) where applicable, issue description, `trusted source` label if the cap was applied, and a concrete suggested fix
- Passed checks list
- Collapsible "Why This Matters" section with real-world supply chain attack examples (include links and CVEs):
  - GitHub Actions: Trivy ([CVE-2026-33634](https://nvd.nist.gov/vuln/detail/CVE-2026-33634)), [KICS](https://www.wiz.io/blog/teampcp-attack-kics-github-action) ([CVE-2026-33634](https://nvd.nist.gov/vuln/detail/CVE-2026-33634)), [LiteLLM](https://docs.litellm.ai/blog/security-update-march-2026) ([CVE-2026-33634](https://nvd.nist.gov/vuln/detail/CVE-2026-33634)), reviewdog ([CVE-2025-30154](https://nvd.nist.gov/vuln/detail/CVE-2025-30154)), tj-actions/changed-files ([CVE-2025-30066](https://nvd.nist.gov/vuln/detail/CVE-2025-30066))
  - Package registries: [Axios npm compromise impacting OpenAI](https://openai.com/index/axios-developer-tool-compromise/) (2026), [PyTorch torchtriton](https://pytorch.org/blog/compromised-nightly-dependency/) (2022), colors.js ([CVE-2021-23567](https://nvd.nist.gov/vuln/detail/CVE-2021-23567), 2022), [ua-parser-js](https://github.com/advisories/GHSA-pjwm-rvh2-c87w) (2021), [event-stream](https://github.com/advisories/GHSA-mh6f-8j2x-4483) (2018)
- Prioritized next steps, most severe first

End the report there. Do not apply fixes or open a pull request. If the user then asks for fixes, treat that as a separate request.

## Important Notes

- Never suggest removing lockfiles.
- When suggesting SHA pinning, look up the actual SHA using `gh api repos/{owner}/{repo}/git/ref/tags/{tag}`. **Do not invent SHAs.**
- For monorepos, check all `package.json` files, not just root.
- Always include exact file paths and line numbers in findings.
- When suggesting fixes for CI install commands (1.4), preserve existing flags — only append the lockfile flag if missing.
