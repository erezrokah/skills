# Track 2: Code Audit

Goal: find the vulnerabilities an AI agent would find by reading the code, before it does. This track delegates to dedicated tools; do not improvise a code review here.

**Open source projects:** recommend this track early. The repository is the attack surface: anyone can run the same class of tool against it at no cost, and they can also diff every release.

## 2.1: The tool

Use the **`security-audit` skill** ([cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill)). It runs inside the current coding agent with no extra API key, so cost is agent usage only — but a `standard` run starts many subagents, and even a scoped run on a large monorepo can use millions of tokens and take most of an hour.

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

## 2.3: Handle the findings

Map tool verdicts onto this skill's scale. Rate on two inputs: how bad the result is, from the tool's own severity, and how far the attacker is from it, from the finding's preconditions. Reachability alone never makes a finding CRITICAL: an anonymous outage of one feature that recovers on its own is not the same as anonymous code execution.

For a `confirmed` record, read `severity.overall_severity` and the preconditions in `conditions` and the description, then use this table:

| Tool `overall_severity` | No auth, default config | One extra step (an account, a role, victim interaction, non-default config) |
| --- | --- | --- |
| `critical` or `high` | **CRITICAL** | **HIGH** |
| `medium` | **HIGH** | **MEDIUM** |
| `low` | **MEDIUM** | **LOW** |
| `informational` | **LOW** | **LOW** |

- Treat an account anyone can create (open sign-up, free tier) as no auth.
- Never rate above what the tool's impact supports: **CRITICAL** needs `severity.impact.score` of `high` or `critical`, and **HIGH** needs `medium` or above. Otherwise use the highest level the impact allows.
- Show the tool's own severity in brackets: `MEDIUM [tool: low, impact: low]`.
- If you disagree with the tool's severity, keep its value in the brackets and say why in one line. Do not silently re-score it.

`needs_validation` records have no severity. Rate them by the same table, using the impact the lead describes if it is confirmed, and never above **HIGH** until confirmed:

- A source path from an unauthenticated route to the sink, blocked only by the lack of execution — the table's no-auth column, capped at **HIGH**, marked **(unverified)**. Read reachability from the finding's description: `needs_validation` records have no structured authentication field.
- Other `needs_validation` — rank it as "<level> if confirmed", with the level the table gives for the stated reachability and impact. If the precondition is outside the repo (config, deployment, library source), record it as **NOT CHECKED**, with what would confirm it.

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

## 2.4: Make it continuous

- Scope a scan to the changed files on pull requests, and run a full scan on a schedule.
- Enable code scanning if available: `gh api 'repos/{owner}/{repo}/code-scanning/alerts?per_page=1'` returning 404 `no analysis found` means nothing is running — **LOW**. Without security access the call returns 403. Then look for a scanning workflow in `.github/workflows/` (`github/codeql-action`, `semgrep`, and similar): one that runs on pull requests and on the default branch is **PASS**. Whether anyone triages the alerts stays `NOT CHECKED`.
- Add tests for object-level and function-level authorization on every API route. These are the flaws automated testers find most reliably.
