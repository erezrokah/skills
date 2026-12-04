# Track 7: Identity, Leaked Secrets and Storage

Entry points that do not fit the other tracks. Each section is independent; ask which apply.

## 7.1: Identity and access

Automated testers use whatever sessions and credentials they are given or find. Stolen or weak accounts skip every other control.

If `org-member` (most need `org-admin`; without it, `null` fields mean `NOT CHECKED`):

- `gh api orgs/{org} -q '{two_factor_requirement_enabled, default_repository_permission, members_can_create_public_repositories}'`
  - 2FA not required — **HIGH**.
  - Members can create public repositories — **MEDIUM**.
- `gh api 'orgs/{org}/members?filter=2fa_disabled'` — any result is **HIGH**.
- `gh api orgs/{org}/outside_collaborators` — review each; unknown or former contractors are **HIGH**.
- `gh api orgs/{org}/installations` — GitHub Apps with org-wide write access nobody recognizes: **HIGH**.
- SAML SSO not enforced where the plan supports it — **MEDIUM**.

Per repository:

- `gh api repos/{owner}/{repo}/keys` — deploy keys with `read_only: false` — **MEDIUM**; unknown keys — **HIGH**. A 404 for a caller without admin rights is `NOT CHECKED`, not "no keys".

Ask about, for every critical system (IdP, cloud, source control, registry, DNS registrar, hosting, payment):

- Phishing-resistant MFA (passkeys or hardware keys) for admins. SMS or none — **HIGH**.
- Offboarding: are accounts and personal tokens revoked the same day?
- Shared accounts and break-glass accounts: who holds them, are they monitored?
- The DNS registrar and domain accounts specifically. Losing them defeats everything else.

## 7.2: Secrets in git history and public places

- Check secret scanning status first (Track 6.1). It covers known provider patterns only.
- For a deeper pass, ask before running a history scanner such as `gitleaks` or `trufflehog` if one is already installed. Do not install one without asking. Report file, commit and secret type, never the value.
- Grep the working tree for committed `.env` files, private keys (`-----BEGIN`), cloud key prefixes, and credentials in IaC source and state (for example `private_key = "-----BEGIN` in a Terraform resource), notebooks, test fixtures and CI logs. Use `grep -rl` so only file names are printed, never the matching line. Exclude schema migrations from "database dump" matches. For each match, decide if it is a placeholder (docs examples, values cut short with `...`, the provider's documented example key), a test fixture used only in development (note which code path loads it, see Track 1.6), or a real credential.
- A shallow clone has partial history. Report a history scan on one as partial, not **PASS**.
- Some keys are made to be public: analytics project keys, Stripe publishable `pk_` keys, Sentry DSNs, Firebase web config. Confirm that a key found in a public image or bundle is the publishable kind, and record it as **LOW**, not as a leaked secret.
- `open-source` or a repo that was ever public: assume any secret ever committed is compromised.

| Finding | Severity |
| --- | --- |
| Live secret in a public repo or its history | **CRITICAL** — rotate first, then clean up |
| Live secret in a private repo | **HIGH** |
| Terraform state, database dump or backup committed | **HIGH** |
| The local secrets or config file the project actually uses (`.env`, `config.toml`, `settings.local.*`, ...) not in `.gitignore` | **MEDIUM** |

Removing a secret from history does not un-leak it. **Rotation is the fix.**

Also ask about secrets outside the repo: public package tarballs and container images (build args, baked-in `.npmrc`), client-side bundles (keys that must stay server-side), public paste and gist accounts of employees, and public CI logs.

## 7.3: Public storage and data services

- AWS: `aws s3control get-public-access-block --account-id {id}` — account-level block not fully enabled — **HIGH**. Per bucket: `aws s3api get-public-access-block --bucket {name}` and `aws s3api get-bucket-policy-status --bucket {name}`. A public bucket not intended as a public website or asset host — **CRITICAL**.
- GCP: `gcloud asset search-all-iam-policies --scope={scope} --query='policy:allUsers OR policy:allAuthenticatedUsers'` — each result needs a documented reason, otherwise **HIGH**.
- Without cloud access, read IaC first: public buckets or ACLs, public subnets, `0.0.0.0/0` ingress on data services, publicly shared snapshots. Record what IaC shows and mark the live state `NOT CHECKED`.
- Other providers: ask for the equivalent (R2 public buckets and `r2.dev` URLs, Azure blob anonymous access, Supabase and Firebase rules).
- Databases, caches, queues and search clusters with a public IP — **CRITICAL** without auth, **HIGH** with auth. They belong on a private network.
- Public snapshots, AMIs and container images containing application code or config — **HIGH**.
- Intentionally public buckets: check that listing is disabled and nothing sensitive shares the bucket — **MEDIUM** otherwise.

## 7.4: Third parties with access

Ask the user to list SaaS tools holding production data or credentials (CI, observability, support desk, analytics, AI coding tools, browser extensions with repo access).

- OAuth apps and integrations with broad scopes nobody uses — **MEDIUM**, revoke.
- Vendor API keys with no expiry and full access — **MEDIUM**.
- AI agents and MCP servers with production credentials or write access: scope them like a CI job (Track 4), and treat content they read as untrusted input.

## 7.5: People

Automated recon collects email formats and employee names for phishing. Ask whether:

- Email authentication is set: SPF, DKIM and a DMARC policy of `quarantine` or `reject` (`dig +short TXT _dmarc.{domain}`). `p=none` or missing — **MEDIUM**.
- Support and helpdesk staff verify identity before resetting MFA or credentials.
- There is a way for employees to report suspicious messages, and they know it.

## 7.6: Least privilege for standing access

Tracks 4 and 5 scope CI tokens and credentials. The same test applies to the standing access that humans, roles and service accounts hold all the time: each should carry the minimum its job needs. Broad or unused grants are the fastest way a single stolen session becomes full control.

Cloud IAM (if access is available; otherwise read IaC first and mark the live state `NOT CHECKED`):

- AWS: look for policies that grant `"Action": "*"` on `"Resource": "*"`, and `AdministratorAccess` attached directly to a user rather than assumed through a role (`aws iam list-policies --scope Local`, `aws iam list-attached-user-policies --user-name {user}`). IAM Access Analyzer unused-access findings (`aws accessanalyzer list-findings`) surface permissions, roles and keys that are never used.
- GCP: `gcloud projects get-iam-policy {project}` — flag the primitive roles `roles/owner` and `roles/editor` bound to members; prefer predefined or custom roles.
- Azure: `az role assignment list --all` — flag `Owner` or `Contributor` at subscription or management-group scope.

Check current provider commands before asserting a result.

| Finding | Severity |
| --- | --- |
| Wildcard admin permission (`*:*`, `AdministratorAccess`, `roles/owner`, `Owner`) held by a human or service account that does not need it | **HIGH** |
| Admin or broad permission attached directly to a user instead of assumed through a role with conditions | **MEDIUM** |
| Standing broad access where just-in-time or time-bound elevation is available but unused | **MEDIUM** |
| Permissions an access analyzer reports as unused, or a role far broader than its actual use | **MEDIUM** — scope it down |
| No periodic review of who holds admin or production access | **LOW** |

GitHub and SaaS access breadth is covered in 7.1 (default repository permission, outside collaborators, app installations) and 7.4 (OAuth and vendor scopes); apply the same minimum-grant test there. Prefer groups and roles to per-person grants, time-bound elevation to standing admin, and a scheduled access review to a one-time cleanup.
