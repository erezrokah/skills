---
name: anti-artex
description: Interactive guide to harden a company or open source project against autonomous AI pentesting tools such as ARTEX. Walks through public entry points that should not be public, code auditing, supply chain, CI least privilege, static credentials vs OIDC, and monitoring. Use when the user asks to secure their company, reduce attack surface, defend against AI hackers or ARTEX, or asks "where do I start with security?". Activate for partial matches like "are our dev environments exposed?", "who can read our CI secrets?", or "should we use OIDC?".
---

# Anti-ARTEX

An interactive hardening guide. It asks the user where to focus, runs one track at a time, and reports findings with fixes. It does not try to do everything in one pass.

## Threat model

ARTEX-style tools are LLM-driven pentest agents: a planner breaks a goal into tasks, workers run real recon and testing tools, and results feed a shared asset graph until a finding is proven. They make a skilled attacker's first week cheap and repeatable. In practice they:

1. **Enumerate everything public** — certificate transparency logs, passive DNS, archived URLs, port and service fingerprints.
2. **Map app surface** — JS bundles, unlinked routes, exposed API specs, source maps.
3. **Test for app-layer flaws** — broken object and function level authorization, JWT/OAuth mistakes, SSRF, injection, GraphQL exposure.
4. **Read code when they can get it** — open source repositories, leaked bundles, public patches.

So the tracks fall into two tiers:

| Tier | Tracks | Why |
| --- | --- | --- |
| **Entry points** — what the tool reaches | 1 Public exposure, 2 Code audit, 3 Supply chain | Remove or fix what is reachable |
| **Blast radius and detection** — what limits damage after a foothold | 4 CI least privilege, 5 Static credentials to OIDC, 6 Monitoring and alerts, 7 Identity, secrets and storage | One bug should not become full compromise, and someone should notice |

**Least privilege** is the organizing principle of the second tier. Every grant — a CI token (Track 4), a credential (Track 5), a human or service account's standing access, a third-party scope (Track 7) — should be the minimum the job needs, scoped and time-bound where the provider allows, and removed when unused. A permission that is broad "to be safe", or kept because no one revisited it, is a finding, not a convenience. When ranking any grant, ask what a stolen copy of it would reach.

Do not claim that a specific tool performs a specific attack. The capability list above is a floor: workers have a general shell and operators add their own skills.

## Rules

- **Authorization first.** Only inspect assets the user confirms they own or are authorized to test. Never probe third-party hosts.
- **Passive before active.** Reading config, DNS and public logs needs no extra confirmation. Sending requests to live hosts needs one confirmation per batch, listing the hosts. Never attempt exploitation, credential guessing, or WAF bypass.
- **Read-only by default.** Propose changes to org, cloud, DNS or hosting settings, and apply them only after explicit confirmation of each change. Code fixes go on a branch in a PR.
- **Secret names only.** Never print, log or copy secret values. If a value appears in output, stop echoing it and tell the user to rotate it.
- **Missing access is a finding, not a failure.** Many checks need org admin or cloud read access. On a permission error or missing token scope, record `NOT CHECKED` with the manual steps, and continue. Skip org-level calls entirely when the `org-member` flag is not set.
- **Absent is not off.** Without admin rights, many endpoints return 404 instead of 403 (`branches/{branch}/protection`, `keys`, `hooks`, `secret-scanning/alerts`), and some fields come back missing or `null` (`security_and_analysis`, org settings). Read these as `NOT CHECKED`, never as "disabled" or "unprotected". Only a caller with admin rights can treat a 404 as absence.
- **Do not install tools without asking.** Do not install or run offensive frameworks against the user's assets as part of this skill.
- **Pin what you run.** Any `npx` command is pinned to an exact version.

## Phase 1: Intake

Detect silently first, then ask. Search the whole repository, not only the root.

In every command in this skill, `{owner}` and `{repo}` are filled in by `gh api`. `gh api` honors `GH_REPO`, but `gh repo view` without an argument resolves from git remotes and ignores it, and in a fork clone with an `upstream` remote both can pick the wrong repository. Resolve the target once, export `GH_REPO={owner}/{repo}`, pass it explicitly to `gh repo view`, and confirm with `gh api repos/{owner}/{repo} -q .full_name` before any check. Every other placeholder (`{org}`, `{env}`, `{default}`, `{domain}`, `{host}`, ...) must be replaced with a real value before running. A 404 from an unreplaced placeholder is not a finding.

| Signal | Flag |
| --- | --- |
| `gh repo view --json nameWithOwner,visibility,isFork,owner` → `visibility: PUBLIC` | `open-source` |
| `gh api users/{login} -q .type` with the `owner.login` from the previous command → `Organization` | `org` |
| `gh api user/memberships/orgs/{login}` succeeds (404 means not a member) | `org-member`; `role: admin` → `org-admin` |
| `gh repo view --json viewerPermission -q .viewerPermission` | record the access level. Not `ADMIN` → repository settings checks (secrets, token defaults, fork approval, runners, collaborators, classic branch protection details) will be `NOT CHECKED`; say so before starting Tracks 4 to 7 |
| `gh repo view --json defaultBranchRef -q .defaultBranchRef.name` | record as the default branch |
| `.github/workflows/*.{yml,yaml}` | `github-actions` |
| `vercel.json` OR `.vercel/` | `vercel` |
| `wrangler.{toml,json,jsonc}` | `cloudflare` |
| `netlify.toml` | `netlify` |
| `app.json`, `heroku.yml`, or `HEROKU_API_KEY` in workflows | `heroku` |
| `isFork: true` from the first command | `fork` — settings on a fork say nothing about upstream, and Dependabot, code scanning and Actions start disabled on forks. Tag such findings as fork artefacts |
| `fly.toml`, `railway.{toml,json}`, `render.yaml`, `app.yaml`, `Procfile` (without Heroku signals) | `paas` — ask which platform hosts what |
| `*.tf`, `cdk.json`, `serverless.yml`, `Pulumi.yaml` | `iac` |
| `AWS_ACCESS_KEY_ID`, `GOOGLE_APPLICATION_CREDENTIALS`, `AZURE_CLIENT_SECRET`, `*_TOKEN`, `*_API_KEY`, `*_WEBHOOK*` referenced as `secrets.*` in workflows (ignore `secrets.GITHUB_TOKEN`, it is issued per job) | `static-creds` |
| `id-token: write` in workflows | `oidc-in-use` |
| `Dockerfile*`, `docker-compose.{yml,yaml}`, `compose.{yml,yaml}`, k8s manifests | `containers` |

Then ask the user, in one message:

1. **Scope** — this repository, the whole GitHub organization, or the whole company (domains, cloud accounts, hosting)?
2. **Assets** — which domains, cloud accounts and hosting platforms are in scope, and do they confirm they are authorized to inspect them?
3. **Focus** — show the menu below with the recommended order and ask which track to start with.

### Recommended order

Default: **1 → 2 → 3 → 4 → 5 → 6 → 7**. Start with Track 1: something that is not reachable cannot be attacked, and removing exposure is usually cheaper than fixing every bug behind it.

Adjust the recommendation:

- `open-source` → recommend **Track 2 (code audit) right after Track 1**, and say why: the code is the attack surface, attackers read it for free, and every public fix is a diff someone can turn into an exploit for unpatched deployments.
- `open-source` and the user confirms nothing deployed is in scope → recommend **2 → 3 → 7 → 4 → 5 → 6**, and reduce Track 1 to confirming that every public repository is meant to be public, plus section 1.6 (shipped defaults) when other people deploy the project.
- `static-creds` and no `oidc-in-use` → flag Track 5 as a likely quick win.
- No `github-actions` and no cloud accounts in scope → mark Tracks 4 and 5 as "little to check" and move them last. Keep them in the menu; if the user picks one, run the checks that still apply (repository settings, branch protection) and mark the rest **N/A**.

### Scope wider than one repository

When the user picks organization or company scope:

- Enumerate repositories with `gh repo list {org} --no-archived --limit 1000 --json nameWithOwner,visibility,isFork`.
- Add to the Track 1 inventory: `gh repo list {org} --visibility public --no-archived`. Ask the user to confirm each public repository is meant to be public. One that is not — **CRITICAL**.
- For per-repository checks (Tracks 2, 4, 5, 7), do not scan everything. Rank repositories — those with deploy workflows, environments or production secrets first, then public ones — show the ranking, and ask how many to cover. Report the rest as `NOT CHECKED`.
- Run org-level checks once, not per repository.

Present the menu as a short table (track, one-line description, recommended position, what access it needs). Let the user pick; do not force the order.

## Phase 2: Run a track

Load only the reference file for the chosen track:

| # | Track | Reference |
| --- | --- | --- |
| 1 | Public entry points that should not be public | [references/public-exposure.md](references/public-exposure.md) |
| 2 | Code audit | [references/code-audit.md](references/code-audit.md) |
| 3 | Supply chain | Run the `supply-chain-auditor` skill in report-only mode. If it is missing, or the installed copy has no report-only rule (an old version), ask before installing or updating: `npx skills@1.4.9 add erezrokah/skills --skill supply-chain-auditor`. Record each auditor finding as a Track 3 finding, with the auditor's check number as the `id` prefix. Do not duplicate its checks here. Runner labels (`runs-on`) and workflow `permissions:` belong to Track 4. The auditor checks pinning only, so also check for known-vulnerable dependencies: open Dependabot alerts (`gh api 'repos/{owner}/{repo}/dependabot/alerts?state=open&severity=critical,high'`), or ask before running the ecosystem's audit command (`npm audit --omit=dev`, `pip-audit`, `cargo audit`), which sends the dependency list to the registry. A known-exploitable vulnerability in a runtime dependency — **HIGH**. An exactly pinned dependency can still be vulnerable. |
| 4 | CI least privilege | [references/ci-least-privilege.md](references/ci-least-privilege.md) |
| 5 | Static credentials to OIDC | [references/oidc.md](references/oidc.md) |
| 6 | Monitoring and alerts | [references/monitoring.md](references/monitoring.md) |
| 7 | Identity, leaked secrets and storage | [references/more-entry-points.md](references/more-entry-points.md) |

Severity scale: **CRITICAL** (reachable and exploitable now) · **HIGH** (one step from exploitation) · **MEDIUM** (defense-in-depth gap) · **LOW** (best practice missing) · **PASS** · **N/A** (the thing checked does not exist here) · **NOT CHECKED** (no access, with manual steps).

Reachability alone does not set the level: also weigh how bad the result is. A finding that anyone can trigger but that only causes a short, self-healing outage of one feature is not CRITICAL. Where a reference file gives a mapping (Track 2, section 2.3), use it.

Severities in the reference files assume the asset guards something. Lower a finding one level when it guards nothing yet (for example an unprotected branch in a repository with no workflows, secrets or releases), and say so.

For each track:

1. Say what will be checked and what access it needs.
2. Run the checks. Collect every "ask the user" item of the track into one message; record unanswered ones as `NOT CHECKED`. Record every finding as `{track, id, severity, asset, evidence, fix}`, where `id` is the reference section number plus a short slug (`4.5-branch-protection`).
3. Report the track's findings, most severe first, each with a concrete fix and the role needed to apply it (repo admin, org owner, cloud admin, DNS admin, developer via PR).
4. Ask: apply a fix now (code via PR, settings after confirmation), move to the next recommended track, pick another track, or stop.

## Phase 3: Scorecard

When the user stops, or all chosen tracks are done, produce:

- Header: scope, date, tracks run, tracks skipped.
- Summary table: track × severity counts, including `NOT CHECKED`.
- **Fix first** — up to five findings ordered by: severity, then reachable from the internet, then effort.
- Per-track findings with evidence and fix.
- **Not checked** — what could not be verified and how to verify it manually.
- What is still open: tracks not run, and a reminder that code audits are additive (one run does not exhaust a codebase).

Do not write the scorecard into a public repository unless the user asks: it is a map of their weaknesses. Offer a path outside the repo or a gitignored directory.

## Important Notes

- Findings about live exposure are time-sensitive. Report CRITICAL exposure immediately, before finishing the track.
- If a real secret or active compromise is found, stop the track and tell the user to rotate and investigate before continuing. If a match looks like a test fixture or sample (test directories, example apps, example keys), ask the user whether it is live before stopping. Still report a fixture when the app loads it at runtime, because every deployment that keeps the default then shares it.
- Never invent API fields, settings names or SHAs. If a check cannot be run, mark it `NOT CHECKED`.
- Keep ARTEX references generic. This skill defends against the class of tool, not one repository.
