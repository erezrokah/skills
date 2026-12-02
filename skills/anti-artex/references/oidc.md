# Track 5: Static Credentials to OIDC

Goal: no long-lived credential should exist that works from anywhere. A static key that leaks from CI logs, a build cache, a developer laptop or a compromised dependency works until someone rotates it. An OIDC token is issued per job, expires in minutes, and can be bound to a specific repository, branch, environment and workflow.

Applies to: `github-actions` plus any cloud, registry or deploy target. Needs: cloud IAM read access for 5.3.

## 5.1: Inventory static credentials

Names only, never values.

- Secrets from Track 4.1, matched against patterns: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `GOOGLE_APPLICATION_CREDENTIALS`, `GCP_SA_KEY`, `AZURE_CLIENT_SECRET`, `AZURE_CREDENTIALS`, `NPM_TOKEN`, `PYPI_TOKEN`, `PYPI_API_TOKEN`, `CARGO_REGISTRY_TOKEN`, `DOCKER_PASSWORD`, `DOCKERHUB_TOKEN`, `VERCEL_TOKEN`, `CLOUDFLARE_API_TOKEN`, `KUBECONFIG`, `SSH_PRIVATE_KEY`, `*_PAT`, `GH_TOKEN`.
- Workflow files: where each is used, and whether an OIDC alternative exists for that target.
- Cloud side, if access is available:
  - AWS: `aws iam generate-credential-report` then `aws iam get-credential-report` — IAM users with active access keys, key age and last use.
  - GCP: `gcloud iam service-accounts list`, then `gcloud iam service-accounts keys list --iam-account {email}` — user-managed keys.

| Finding | Severity |
| --- | --- |
| Static cloud credential in CI where the provider supports OIDC | **HIGH** |
| Static credential with admin or wildcard permissions | **CRITICAL** |
| Access key older than 90 days, or never rotated | **MEDIUM** |
| Active key not used in 90 days | **MEDIUM** — delete it |
| Registry publish token where trusted publishing is available | **HIGH** |
| Classic GitHub PAT used in CI | **HIGH** — replace with `GITHUB_TOKEN`, a GitHub App token, or a fine-grained PAT with expiry |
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
| HashiCorp Vault | JWT auth method bound to GitHub claims |
| Cloudflare, Vercel and other deploy tokens | Check current provider docs for OIDC support. If none: a token scoped to one project, in a protected environment |

The job needs `permissions: id-token: write`, and should declare an `environment:` so the token carries an environment claim.

Order the migration by blast radius: production cloud admin first, publish tokens next, read-only tokens last. After each migration, **delete the static key at the provider**, not only the GitHub secret.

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
