# Track 6: Monitoring and Alerts

Goal: when something gets in, someone finds out the same day. Automated agents work at machine speed, pace their requests and back off on rate limits, so volume-based detection alone is weak. Alert on **events that should never happen**, not only on traffic spikes.

For each item ask three questions: is it logged, is there an alert, and does the alert reach a person who will act on it? A log nobody reads is **MEDIUM**, not PASS.

## 6.1: Source control and CI

- Secret scanning and push protection: `gh api repos/{owner}/{repo} -q .security_and_analysis`. The field is missing for callers without admin rights. That is `NOT CHECKED`, not disabled. The alerts endpoint returns 404 to the same callers.
  - `secret_scanning` disabled — **HIGH**. `secret_scanning_push_protection` disabled — **HIGH**.
  - Open alerts: `gh api 'repos/{owner}/{repo}/secret-scanning/alerts?state=open&per_page=1'` — any open alert is **CRITICAL** until the secret is rotated. No alerts does not mean no secrets: scanning matches known provider patterns only, and may not cover history imported into a fork. Run Track 7.2 regardless.
- Dependency alerts: `gh api 'repos/{owner}/{repo}/dependabot/alerts?state=open&per_page=1'` — 403 "disabled" is **MEDIUM**.
- Audit log, if `org-admin`: `gh api orgs/{org}/audit-log` (availability depends on plan). No streaming to a SIEM or log store, or nobody reviewing it — **MEDIUM**.
- Alert on: new deploy key, new PAT or app installation, new outside collaborator, repository made public, branch protection or ruleset changed, environment protection changed, workflow file changed on a deploy branch, new self-hosted runner, secret scanning alert. Each without an alert — **MEDIUM**.
- Webhooks: `gh api repos/{owner}/{repo}/hooks` (needs repo admin) — unknown destinations are **HIGH**. `gh` prints an `admin:repo_hook` scope hint after unrelated 404s; do not treat that hint as the cause.

## 6.2: External surface

Ties back to Track 1, so the inventory stays current.

- **Certificate transparency monitoring** for company domains (Cloudflare CT alerts, Cert Spotter, or similar). None — **MEDIUM**. A certificate nobody expected is either shadow IT or an attacker.
- **New public deployments and DNS records:** alert when a new project, hostname or public load balancer appears. None — **MEDIUM**.
- **Periodic re-run of Track 1.** No schedule — **LOW**.

## 6.3: Cloud

Run what access allows; otherwise ask.

- AWS: `aws cloudtrail describe-trails` (no multi-region trail — **HIGH**), `aws guardduty list-detectors` (none — **MEDIUM**), `aws accessanalyzer list-analyzers` (none — **MEDIUM**; with one, `aws accessanalyzer list-findings-v2 --analyzer-arn {arn}` lists resources shared publicly or cross-account).
- GCP: `gcloud logging sinks list` (audit logs not exported — **MEDIUM**), and whether Data Access audit logs are enabled for sensitive services.
- Alert on: root or break-glass login, new IAM user or access key, new OIDC provider or trust policy change, policy attaching admin, public bucket or snapshot, security group opened to `0.0.0.0/0`, logging disabled, credentials used from a new network or region. Each without an alert — **MEDIUM**; no alerting at all — **HIGH**.
- Logs stored in the same account an attacker would compromise, with no immutability — **MEDIUM**.

## 6.4: Application and edge

- WAF or bot management in front of public apps, in blocking mode — detection-only with no review is **MEDIUM**.
- Alerts on patterns automated testers produce: bursts of 401/403/404 from one client across many routes, sequential ID access across tenants, requests for `/swagger`, `/.git/`, `/.env`, `*.map`, GraphQL introspection queries, auth endpoints hit with many accounts. None — **MEDIUM**.
- Authentication events (login, MFA change, password reset, token creation, role change) logged with actor and source — missing is **HIGH**.
- Rate limits on authentication and expensive endpoints, keyed on something the client cannot spoof.
- Do not rely on User-Agent to detect these tools. Identifying headers are optional and trivially changed.

## 6.5: Tripwires

Cheap, high-signal detection for a foothold. Recommend at least one of each. None deployed — **LOW**.

- **Canary credentials:** an unused cloud key or API token placed where an intruder would look (CI variables, a config file, an internal wiki) with an alert on any use.
- **Canary hosts and routes:** a DNS name or path that no legitimate user visits, alerting on any request.
- **Canary records:** a fake tenant or user whose access always alerts.

## 6.6: Response readiness

Alerts are only useful if someone can act. Ask, and flag missing answers as **MEDIUM**:

- Who is paged for a security alert, and outside working hours?
- Is there a written runbook for rotating every credential from Track 5 quickly? Has it been tested?
- Is there a published security contact (`SECURITY.md`, `/.well-known/security.txt`) so outside reporters can reach you?
- How long are logs retained? Under 90 days makes investigations hard.
