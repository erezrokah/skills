# Track 5: Static Credentials to OIDC

Goal: no long-lived credential should exist that works from anywhere. A static key that leaks from CI logs, a build cache, a developer laptop or a compromised dependency works until someone rotates it. An OIDC token is issued per job, expires in minutes, and can be bound to a specific repository, branch, environment and workflow.

Applies to: `github-actions` plus any cloud, registry or deploy target. Needs: cloud IAM read access for 5.3.

## 5.1: Inventory static credentials

Names only, never values.

- Every secret from Track 4.1 and every `secrets.*` name in workflow files except `GITHUB_TOKEN`. Common names: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `GOOGLE_APPLICATION_CREDENTIALS`, `GCP_SA_KEY`, `AZURE_CLIENT_SECRET`, `AZURE_CREDENTIALS`, `NPM_TOKEN`, `PYPI_TOKEN`, `PYPI_API_TOKEN`, `CARGO_REGISTRY_TOKEN`, `DOCKER_PASSWORD`, `DOCKERHUB_TOKEN`, `VERCEL_TOKEN`, `CLOUDFLARE_API_TOKEN`, `HEROKU_API_KEY`, `KUBECONFIG`, `SSH_PRIVATE_KEY`, `*_PAT`, `GH_TOKEN`, `*_API_KEY`, `BOT_TOKEN`, `*_ADMIN_TOKEN`, `*_WEBHOOK*`.
- Workflow files: where each is used, and whether an OIDC alternative exists for that target. A token's scope usually cannot be read without its value. Infer it from the API calls the workflow makes (for example a call that changes organization settings needs org admin), and record the exact scope as `NOT CHECKED` with the manual step: the token owner's settings page, or the org's list of fine-grained tokens.
- Match on the secret name in `secrets.{NAME}`, not on the variable it is assigned to. `secrets.GITHUB_TOKEN` is the per-job token and is not a static credential. A secret named `GH_TOKEN`, `GH_PAT` or similar is a personal access token or app credential that someone created.
- A credential read by a workflow that untrusted users can trigger (`pull_request_target`, `issue_comment`, `workflow_run`; see Track 3) — escalate one level.
- GitHub personal access tokens: the workflow file does not show if a token is classic or fine-grained, or which scopes it has. Do not guess. A comment in the workflow is a hint, not evidence. Ask the token owner to check under **Settings → Developer settings → Personal access tokens**. Classic tokens start with `ghp_` and fine-grained tokens start with `github_pat_`, but do not ask for the value. Until confirmed, report the token as type unknown (see the table) with a `NOT CHECKED` item for the type.
- Cloud side, if access is available:
  - AWS: `aws iam generate-credential-report` then `aws iam get-credential-report` — IAM users with active access keys, key age and last use.
  - GCP: `gcloud iam service-accounts list`, then `gcloud iam service-accounts keys list --iam-account {email}` — user-managed keys.

| Finding | Severity |
| --- | --- |
| Static cloud credential in CI where the provider supports OIDC | **HIGH** |
| Static credential with admin or wildcard permissions | **HIGH**; **CRITICAL** when a workflow that untrusted users can trigger reads it |
| Access key older than 90 days, or never rotated | **MEDIUM** |
| Active key not used in 90 days | **MEDIUM** — delete it |
| Registry publish token where trusted publishing is available | **HIGH** |
| Classic GitHub PAT used in CI | **HIGH** — replace with `GITHUB_TOKEN`, a GitHub App token, or a fine-grained PAT with expiry |
| GitHub PAT used in CI, type not confirmed | **MEDIUM**, plus `NOT CHECKED` for the type. If confirmed classic, raise to **HIGH** |
| OIDC exists only on a plan or program the account may not have (for example Docker Hub) | **HIGH** if the account is eligible, otherwise the row below. If eligibility is unknown, report the row below and ask |
| Static credential where no OIDC option exists | **LOW** if scoped to one resource, stored in an environment (Track 4) and rotated; otherwise **MEDIUM** |

## 5.2: Migration targets

| Target | Replacement |
| --- | --- |
| AWS | IAM OIDC provider for `token.actions.githubusercontent.com` + role assumed via `aws-actions/configure-aws-credentials` |
| GCP | Workload Identity Federation pool and provider + `google-github-actions/auth` |
| Azure | Federated credential on an app registration or managed identity + `azure/login` |
| npm, PyPI, RubyGems, crates.io | Trusted publishing configured on the registry for the exact repo and workflow file |
| Container registries on the cloud provider (ECR, Artifact Registry, ACR) | The cloud OIDC role above |
| GHCR | `GITHUB_TOKEN` with `packages: write` on the publishing job only |
| GitHub API from CI (bot PATs, org admin tokens, push, open PRs, comment) | `GITHUB_TOKEN` with job-level permissions when it is enough. A push or PR made with `GITHUB_TOKEN` does not start other workflows. If the PAT exists to trigger the next workflow, or needs more than `GITHUB_TOKEN` can do, use a GitHub App installation token (`actions/create-github-app-token`) with only the permissions the job needs |
| Docker Hub | Docker OIDC connection + `docker/login-action` (v4.5.0 or later). Only for Docker organizations on Team, Business or the Docker-Sponsored Open Source program; check eligibility and current docs. Otherwise an organization access token limited to the pushed repositories, with an expiry |
| LLM and other SaaS API keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) | Usually no OIDC option. A key dedicated to CI, with a spend limit, in an environment, never in a job that runs untrusted input |
| HashiCorp Vault | JWT auth method bound to GitHub claims |
| Cloudflare, Vercel, Heroku and other deploy tokens | Check current provider docs for OIDC support. If none: a token scoped to one project, in a protected environment |

The job needs `permissions: id-token: write`, and should declare an `environment:` so the token carries an environment claim.

Order the migration by blast radius: production cloud admin first, publish tokens next, read-only tokens last. After each migration, **delete the static key at the provider**, not only the GitHub secret.

**Verify the migration actually completed.** OIDC configured next to a static key that still works is not a migration — the old key is still a credential that works from anywhere. After each target moves to OIDC, confirm the static credential is gone at the provider, not just removed from the GitHub secret:

- AWS: `aws iam list-access-keys --user-name {ci-user}` shows no active key for the CI identity. Setting a key `Inactive` is not deleting it.
- GCP: `gcloud iam service-accounts keys list --iam-account {email}` shows no user-managed key.
- Registry and SaaS: the old token is revoked at the provider, not only removed from CI.

| Finding | Severity |
| --- | --- |
| OIDC configured for a target, but a static credential for the same target is still active | **HIGH** — the migration is incomplete and the leftover key still works from anywhere |
| Static key left `Inactive`/disabled at the provider instead of deleted | **MEDIUM** — it can be re-enabled; delete it |

## 5.3: Audit the trust policy

Moving to OIDC with a loose trust policy is the common failure: the credential is short-lived but anyone can ask for one.

- AWS: `aws iam list-open-id-connect-providers`, then `aws iam list-roles` and read `AssumeRolePolicyDocument` for roles trusting the GitHub provider.
- GCP: `gcloud iam workload-identity-pools list --location=global`, then each provider's attribute condition and the service account bindings.
- GitHub side: `gh api repos/{owner}/{repo}/actions/oidc/customization/sub` shows the subject claim format.

| Finding | Severity |
| --- | --- |
| No condition on `sub` (only `aud` checked) — any GitHub repository can assume the role | **CRITICAL** |
| `sub` matches `repo:{org}/*` — every repo in the org, including new ones | **HIGH** |
| `sub` matches `repo:{org}/{repo}:*` — any branch, any pull request, any workflow | **HIGH** |
| `sub` bound to a branch (`ref:refs/heads/main`) but not an environment | **MEDIUM** |
| `sub` bound to `repo:{org}/{repo}:environment:{env}` and that environment is protected (Track 4.2) | **PASS** |
| GCP provider with no attribute condition | **CRITICAL** |
| Role permissions broader than the job needs | **MEDIUM** (HIGH for admin) |

Tighten further where supported by checking `job_workflow_ref` so only one workflow file can assume the role, and use separate roles for plan/read and apply/deploy.

Repository renames and transfers change who owns a `repo:{org}/{repo}` subject. If `use_immutable_subject` is `false`, mention that ID-based subjects avoid this.

## 5.4: Beyond CI

The same rule applies outside CI. Ask about, and flag as **MEDIUM** unless scoped and rotated:

- Workloads using static cloud keys in environment variables instead of instance, pod or task roles.
- Developers with long-lived cloud keys on laptops instead of SSO-issued sessions.
- Service-to-service API keys with no expiry, and deploy keys or PATs owned by a person rather than an app.

## 5.5: Enforce rotation on the credentials that stay

Some credentials cannot move to OIDC: the provider has no OIDC support, or it is a SaaS or service-to-service API key. For every one that stays static, the control is rotation — a short, enforced maximum lifetime, so a leaked key stops working on its own. "We rotate it when we remember" is not a control. Check that an enforced mechanism exists, not that someone rotated it once recently.

Where to look:

- GitHub fine-grained PAT: it carries an expiry (one year maximum); classic PATs can have none. An organization can cap token lifetime with a personal-access-token policy. No expiry is a finding.
- AWS IAM user keys: there is no native max-age, so rotation has to be enforced out of band — the AWS Config managed rule `access-keys-rotated` (with `maxAccessKeyAge`), or a scheduled rotation job. For a secret stored in AWS Secrets Manager, its native rotation schedule.
- GCP service-account keys: the org policy constraint `constraints/iam.serviceAccountKeyExpiryHours` caps user-managed key lifetime; without it, those keys never expire.
- Secret managers and Vault: Vault dynamic secrets are leased and auto-revoked on a short TTL — the strongest form. Prefer them to any long-lived key.
- Registry and SaaS tokens: set an expiry where the provider allows it (npm granular tokens, Docker organization access tokens, and similar), and name a rotation owner.

Confirm current provider docs before asserting a mechanism exists; where you cannot read whether rotation is enforced, record it as `NOT CHECKED` with the manual step.

| Finding | Severity |
| --- | --- |
| Static credential with no expiry and no enforced rotation mechanism | **MEDIUM**; **HIGH** if it has admin or wildcard permissions, or publishes a package |
| Rotation left to a human on no schedule (no expiry, no config rule, no automated job) | **MEDIUM** |
| An expiry or max-age policy is enforced and the current key is within it | **PASS** — still prefer OIDC or dynamic secrets where they exist |
| Whether rotation is actually enforced cannot be read from available access | **NOT CHECKED**, with the manual step: the provider's key and rotation settings |

Rotation only limits the window a leaked key is useful; it does not make the key safe to leak. Rank it below moving to OIDC and above leaving the credential untouched.
