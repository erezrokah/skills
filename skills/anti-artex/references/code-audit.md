# Track 2: Code Audit

Goal: find the vulnerabilities an AI agent would find by reading the code, before it does. This track delegates to dedicated tools; do not improvise a code review here.

**Open source projects:** recommend this track early. The repository is the attack surface: anyone can run the same class of tool against it at no cost, and they can also diff every release.

## 2.1: Choose the tool

| Option | Use when | Cost |
| --- | --- | --- |
| **`security-audit` skill** ([cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill)) | Default. Runs inside the current coding agent, no extra API key. | Agent usage only, but a `standard` run starts many subagents. Even a scoped run on a large monorepo can use millions of tokens and take most of an hour |
| **deepsec** ([vercel-labs/deepsec](https://github.com/vercel-labs/deepsec)) | Large repositories where a full-coverage scan of every file is worth paying for, or PR-diff scanning in CI. | Per-file model spend, can be large |

Explain both and let the user choose. Running both is reasonable: they overlap but do not find the same things.

**Large repositories and monorepos:** do not try to cover every file in one run. Rank packages by exposure: authentication and session handling, request routing and middleware, API handlers, code that checks object ownership (records, tenants, teams), token and link verification, webhooks and file upload. Show the ranking. Scan the top slice first, and say in the scorecard that coverage is partial and which packages were left out.

## 2.2: `security-audit` skill

If `security-audit` is not in the session's available skills, ask before installing:

```bash
npx skills@1.4.9 add https://github.com/cloudflare/security-audit-skill --skill security-audit
```

Then invoke the skill named `security-audit` with an explicit full-audit request (for example "security audit this codebase"). A vague request gets guidance or a clarifying question, not a report. Give the target path explicitly. On a large repository, also name the slice to cover (see 2.1). The coverage critic lists units it deferred: plan them as the next run.

Tell the user:

- Profiles are `quick`, `standard` (default) and `deep`. `quick` and scoped runs are partial coverage.
- It is source-first: it does not probe deployed endpoints. Facts outside the repo come back as `needs_validation`.
- It needs Node.js and, to execute target code, an OS-enforced sandbox. Without one, nothing can reach `confirmed`: every lead stays `needs_validation`.
- Even `quick` fans out to many subagents and can use millions of tokens on a mid-size repository. Say so before starting.
- Reports default to `~/security-audit-skill/<repo-name>/run-<N>`, outside the repo. Keep it that way for public repos.
- Runs are additive. One run does not exhaust the codebase; schedule repeats.

## 2.3: deepsec

**Confirm cost before running.** Its own documentation warns that large codebases can cost thousands of dollars. Start with the read-only plan (`npx deepsec@2.3.16 init --plan --output json`), show the user what it will scan and the per-file cost guidance from the deepsec docs, agree on a cap, and always set it:

```bash
npx deepsec@2.3.16 init --max-cost-usd {cap} --max-duration {duration}
```

Tell the user:

- It needs model access: Vercel AI Gateway (default), their own provider key, or a locally logged-in agent CLI (`--model-auth local`).
- Code snippets are sent to the model provider.
- Treat it like a coding agent with shell access. Vendored or third-party code in the repo is a prompt-injection risk for the scanner.
- It writes state to `.deepsec/`. Export findings from inside that directory with `pnpm deepsec export --format md-dir --out {dir}`, and choose an output directory outside a public repo.
- The caps stop at a resumable boundary. Hitting one is not a failure; ask before resuming with a higher cap.
- Expect false positives from a single pass; the `revalidate` step lowers them and costs about as much as the first pass.

## 2.4: Handle the findings

Map tool verdicts onto this skill's scale, and quote the tool's own severity next to it:

- Confirmed and reachable from the internet without auth — **CRITICAL**.
- Confirmed behind auth — **HIGH**.
- `needs_validation` with a source path from an unauthenticated route to the sink, blocked only by the lack of execution — **HIGH (unverified)**. Read reachability from the finding's description: `needs_validation` records have no structured authentication field.
- Other `needs_validation` — rank it as "CRITICAL if confirmed" or "HIGH if confirmed" by the reachability the tool states. If the precondition is outside the repo (config, deployment, library source), record it as **NOT CHECKED**, with what would confirm it.

Without a sandbox, most leads come back `needs_validation`, and they still need an order.

Read the project's security policy (`SECURITY.md`, a "what not to report" or security-reports docs page) before you rank. Findings it lists as accepted risk are not vulnerabilities for this project: report them once as **LOW** "documented accepted risk", with a one-line note on whether the documentation is clear enough for deployers. Leads in classes that it excludes from scope go last, with a note.

If you find a probable vulnerability in a project the user does not own, stop and tell the user. Do not report it anywhere. The project's security policy decides the channel, and the user decides whether to use it.

Cross-reference with Track 1: a confirmed bug in a service that should not be public is fixed fastest by removing the exposure, then patching.

**Open source disclosure hygiene** (`open-source`):

- Do not open public issues or PRs for unpatched vulnerabilities. Use a [private security advisory and temporary private fork](https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/about-repository-security-advisories).
- `gh api repos/{owner}/{repo}/private-vulnerability-reporting` → `enabled: false` — **MEDIUM**. Researchers and their agents have no private channel.
- No `SECURITY.md` — **LOW**.
- Ship the fix and the advisory together. A public fix commit without a release leaves every deployment exposed to patch diffing.
- Keep audit reports and scanner state out of the public repo.

## 2.5: Make it continuous

- Run a diff-scoped scan on pull requests (both tools support diff mode), and a full scan on a schedule.
- Enable code scanning if available: `gh api 'repos/{owner}/{repo}/code-scanning/alerts?per_page=1'` returning 404 `no analysis found` means nothing is running — **LOW**. Without security access the call returns 403. Then look for a scanning workflow in `.github/workflows/` (`github/codeql-action`, `semgrep`, and similar): one that runs on pull requests and on the default branch is **PASS**. Whether anyone triages the alerts stays `NOT CHECKED`.
- Add tests for object-level and function-level authorization on every API route. These are the flaws automated testers find most reliably.
