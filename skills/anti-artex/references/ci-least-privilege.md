# Track 4: CI Least Privilege

Goal: a compromised contributor account, a malicious pull request or a hijacked dependency in CI should not be able to reach production secrets.

The question for every secret: **who can cause a workflow to run that reads it?** With plain repository secrets the answer is anyone with write access, from any branch, by pushing a new workflow file.

Applies to: `github-actions`. Needs: repo admin for most checks, org admin for org-level ones. This track does not repeat `supply-chain-auditor` checks (SHA pinning, dangerous triggers); run Track 3 for those.

## 4.1: Secret scope

List names only:

- `gh secret list` (repository), `gh secret list --env {env}` (per environment).
- Only if `org`: `gh secret list --org {org}` (organization), `gh api repos/{owner}/{repo}/actions/organization-secrets` (org secrets visible to this repo).
- `gh api repos/{owner}/{repo}/environments` for environments.

| Finding | Severity |
| --- | --- |
| Deploy, cloud, registry or signing credential stored as a **repository** or **organization** secret, not an environment secret | **HIGH** |
| Organization secret with visibility `all` repositories | **HIGH** (CRITICAL for production credentials) |
| No environments defined, and workflows deploy | **HIGH** |
| Same credential used for production and non-production (look for one secret used with different app names, accounts or URLs selected by branch) | **MEDIUM** |
| Secrets no workflow references | **LOW** — delete them |

Fix: move every sensitive secret into an environment, and reference it only from jobs that declare `environment: {name}`.

## 4.2: Environment protection

For each environment: `gh api repos/{owner}/{repo}/environments/{env}` (read `protection_rules`, `deployment_branch_policy`) and `gh api repos/{owner}/{repo}/environments/{env}/deployment-branch-policies`.

| Finding | Severity |
| --- | --- |
| Environment with secrets and `deployment_branch_policy: null` (any branch can deploy) | **HIGH** — the environment adds no protection |
| Production environment without required reviewers | **MEDIUM** |
| Required reviewers set but self-review allowed (`prevent_self_review: false`) | **MEDIUM** |
| Admin bypass allowed on production (`can_admins_bypass: true`) | **LOW** |
| Branch policy allows wildcard patterns that any writer can create (`release/*`) without a matching ruleset | **MEDIUM** |

Fix: restrict to protected branches or specific tags, add required reviewers for production, and protect those branches (4.5).

## 4.3: Limit by workflow, not only by branch

Branch restrictions do not stop a new workflow file on an allowed branch from reading the environment's secrets. Job conditions such as `if: github.ref == 'refs/heads/main'` or `if: github.repository == '{org}/{repo}'` protect even less: anyone who can push a workflow file can leave them out. Options, strongest first:

1. Use OIDC and pin the cloud trust policy to the workflow (`job_workflow_ref`) and environment (Track 5).
2. Require changes to `.github/workflows/` to be reviewed: a `CODEOWNERS` entry for `.github/` plus a ruleset requiring code owner review.
3. Centralize deploys in a reusable workflow in a separate, tightly controlled repository.

No control on who can change workflow files on deploy branches — **MEDIUM**.

## 4.4: Token permissions

- `gh api repos/{owner}/{repo}/actions/permissions/workflow`:
  - `default_workflow_permissions: write` — **HIGH**. Fix: set to `read`.
  - `can_approve_pull_request_reviews: true` — **MEDIUM**. A workflow can approve its own PR.
- In workflow files (**N/A** if there are none): no top-level `permissions:` block and at least one job without its own `permissions:` — **MEDIUM**, one finding per workflow file. `permissions: write-all` — **HIGH**. Fix: `permissions: {}` or `contents: read` at the top, with per-job grants.
- `gh api repos/{owner}/{repo}/actions/permissions`: `allowed_actions: all` — **LOW**; `sha_pinning_required: false` — **LOW** (enforces what Track 3 checks).
- Org defaults, if `org`: `gh api orgs/{org}/actions/permissions/workflow`.

## 4.5: Who can trigger and who can merge

- `gh api repos/{owner}/{repo}/actions/permissions/fork-pr-contributor-approval` (matters for `open-source`), by `approval_policy`:
  - `first_time_contributors_new_to_github` — **MEDIUM**. Any aged account runs workflows on its first PR.
  - `first_time_contributors` (the default) — **LOW**. One merged typo fix removes the gate.
  - `all_external_contributors` — **PASS**.
- `gh api repos/{owner}/{repo}/rulesets` and `gh api repos/{owner}/{repo}/branches/{default}/protection` (404 means unprotected):
  - Default or deploy branch with no ruleset or protection — **HIGH**.
  - No required pull request review, or force pushes allowed, on a deploy branch — **MEDIUM**.
  - Workflows that deploy or publish on tag push (`on: push: tags`) or on release, with no ruleset targeting tags — **MEDIUM**.
- `gh api repos/{owner}/{repo}/actions/runners`: self-hosted runners on a public repository, or non-ephemeral runners shared across repos with different trust levels — **HIGH**.
- Workflows where secrets are available to jobs that run untrusted code (PR head checkout, `npm install` of unreviewed dependencies) in the same job as a deploy credential — **HIGH**. Fix: split into separate jobs so only the deploy job declares the environment.

## 4.6: Write access

- If `org`: `gh api 'repos/{owner}/{repo}/collaborators?affiliation=outside'` — outside collaborators with write or higher: **MEDIUM**, review each.
- Otherwise: `gh api 'repos/{owner}/{repo}/collaborators?affiliation=direct'` — anyone other than the owner with write or higher: **MEDIUM**, review each.
- If `org`: `gh api orgs/{org} -q .default_repository_permission` — `write` or `admin` means every member can push workflows to every repo: **HIGH**. Fix: `read` or `none`, grant write through teams.

## Other CI systems

The same questions apply to GitLab CI, CircleCI, Buildkite and others: are variables protected and scoped to protected branches and environments, can a merge request from a fork read them, can a runner be shared across trust levels. Ask the user which system they use and check its equivalent settings.
