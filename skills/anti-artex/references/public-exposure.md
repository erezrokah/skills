# Track 1: Public Entry Points That Should Not Be Public

Goal: build the same asset list an attacker's recon would build, then decide for each asset whether it should be public at all.

Needs: the list of in-scope domains from intake. Hosting and DNS access improves coverage but is optional.

No domain in scope (for example an open source project with no deployment): mark 1.1–1.3 **N/A**, check 1.4 from IaC, and with confirmation run 1.5 against a local instance bound to `127.0.0.1`. Every self-hosted deployment of the project inherits what 1.5 finds.

## 1.1: Build the inventory (passive)

Tell the user which third-party services will receive their domain names (crt.sh below) before querying. The data is already public, but the query is theirs to approve.

- **Certificate transparency:** `curl -s 'https://crt.sh/?q=%25.{domain}&output=json'` and collect unique `name_value` entries. Every certificate ever issued for a hostname is public, including `staging-`, `internal-`, `admin-` names.
- **DNS:** if the user has DNS provider access, export the zone. It is more complete than CT logs. Otherwise resolve each discovered name with `dig +short {host}` and `dig +short CNAME {host}`.
- **Hosting platforms:** list projects and their domains for each detected platform (`vercel project list`, Cloudflare dashboard or API, Netlify sites, cloud load balancers).
- **Deployments recorded on GitHub:** `gh api 'repos/{owner}/{repo}/deployments?per_page=100'`, then `gh api repos/{owner}/{repo}/deployments/{id}/statuses -q '.[0].environment_url'`. Hosting integrations post preview and production URLs here. For a public repository anyone can read them, so attackers find preview hosts here first.
- **Repo config:** grep the repo for hostnames in IaC, `wrangler.*`, `vercel.json`, `netlify.toml`, workflow `environment.url` values and `.env.example`.

Output a table: `host | resolves to | source | owner | purpose | intended audience (public / customers / employees / nobody)`. Ask the user to fill in the audience for anything unclear. **Unknown owner or purpose is itself a HIGH finding.**

## 1.2: Classify each host

Ask before sending requests. List the hosts, then for each run a single `curl -sI https://{host}` and record status, redirects and auth challenges. No path brute forcing, no login attempts.

| Observation | Severity |
| --- | --- |
| Internal tool, admin panel, dashboard, database UI, CI server or observability UI reachable without auth | **CRITICAL** |
| Dev, staging or preview environment reachable without auth | **HIGH** (CRITICAL if it uses production data or credentials) |
| Host intended for employees protected only by an app-level login page | **MEDIUM** — the login page and everything behind a bypass is still attack surface |
| CNAME points to a deprovisioned service (no such bucket, app or site) | **HIGH** — subdomain takeover |
| DNS record resolves to an IP the company no longer owns | **HIGH** |
| Host intended for nobody (forgotten, deprecated) | **HIGH** — delete it |
| Public host with a documented owner and purpose | **PASS** |

Common name patterns to look at first: `dev`, `staging`, `stg`, `test`, `qa`, `preview`, `demo`, `internal`, `admin`, `vpn`, `grafana`, `kibana`, `jenkins`, `argocd`, `sentry`, `metabase`, `retool`, `storybook`, `docs-internal`, `api-dev`, `old`, `legacy`.

## 1.3: Preview and development deployments

Preview URLs are guessable or discoverable and often run unreviewed branch code with real credentials.

- **Vercel** (`vercel`): `vercel project protection {name} --json`. Deployment protection off for previews — **HIGH**. Also review Protection Bypass for Automation tokens and shareable links.
- **Cloudflare Workers** (`cloudflare`): in `wrangler.*`, check `workers_dev` and `preview_urls`. A production Worker also served on `*.workers.dev`, or preview URLs enabled without Cloudflare Access in front — **HIGH**. Fix: set both to `false`, or put Access on them.
- **Netlify** (`netlify`): deploy previews and branch deploys without password or SSO protection — **HIGH**.
- **Anything else:** PR environments, ephemeral clusters, tunnels (ngrok, cloudflared) left running — ask.

Preview environments that can read production secrets or data — escalate one level.

## 1.4: Direct-to-origin access

If a CDN or WAF fronts the app, the origin must reject traffic that does not come through it. Check whether origin hostnames or IPs appear in the inventory (CT logs, old DNS records, `origin.`, `direct.`, cloud default hostnames like `*.run.app`, `*.elb.amazonaws.com`, `*.azurewebsites.net`).

- Origin reachable directly and serving the app — **HIGH**. WAF, bot protection and rate limits are bypassed.
- With IaC: check that workload security groups or firewall rules accept the app port only from the load balancer or CDN, not `0.0.0.0/0`. This needs no live request.
- Fix: allowlist CDN IP ranges, authenticated origin pulls (mTLS), a private tunnel, or a shared-secret header verified at origin.

## 1.5: What production leaks about itself

These hand the attacker the map the tool would otherwise have to build. Check the repo build config, and with confirmation fetch the specific URL on production hosts.

Single-page apps return `200` and the HTML index for every unknown path. Fetch `/` first and treat any response with the same content type and size as "not present"; a status code alone produces false positives for `/.git/`, `/.env` and `.map` files.

To list routes shipped in the bundle, grep the main JS file for route definitions (Angular builds emit ``path:`admin` ``, React Router `path:"/admin"`), then for API prefixes such as `/api/admin` or `/admin/api`.

| Check | Severity |
| --- | --- |
| Directory listing or file share public (`/files`, `/backup`, `/uploads`, `/logs`, `autoindex on`, `serve-index`) | **CRITICAL** if it lists keys, backups or logs, otherwise **HIGH** |
| Admin or configuration API answers without a session (one `GET` to an admin endpoint found in the bundle, no credentials) | **HIGH** (CRITICAL if it returns secrets or allows writes) |
| Source maps served in production (`productionBrowserSourceMaps: true`, `sourcemap: true` with public upload, `.map` files reachable) | **MEDIUM** |
| OpenAPI/Swagger UI or spec public for a non-public API (`/swagger`, `/api-docs`, `/openapi.json`) | **MEDIUM** (HIGH if it documents admin endpoints) |
| GraphQL introspection enabled in production for a non-public API | **MEDIUM** |
| Admin or internal routes shipped in the public JS bundle | **MEDIUM** — authorization must be enforced on the server regardless |
| Debug endpoints, stack traces, framework debug mode, `/.git/`, `/.env`, actuator or metrics endpoints public | **CRITICAL** if secrets or internals are exposed, otherwise **HIGH** |
| Rate limiting keyed on a client-supplied header (`X-Forwarded-For`) when not behind a trusted proxy | **MEDIUM** |

## 1.6: Shipped defaults (open source that others deploy)

When other people self-host the project, their deployments are the real attack surface, and they start from what the project ships. Check the release artifact, not only the source:

- Run the published image or release locally, bound to `127.0.0.1` only, with throwaway secrets. Before the first start, read the docs and code for telemetry, license or update checks, and turn them off, so that a local test sends nothing to third-party hosts. Say which outbound calls you could not turn off.
- Send the 1.5 checks to the local instance only. Use paths that the route table in the code shows exist. Do not guess paths.
- Look for:

| Check | Severity |
| --- | --- |
| Image or start script runs without production mode (`NODE_ENV`, `RAILS_ENV`, `APP_ENV`, debug flags), so errors return stack traces or debug pages | **HIGH** (CRITICAL if secrets or config are exposed) |
| Example compose or manifests publish the database, cache, metrics or admin ports on all interfaces (`5432:5432` instead of `127.0.0.1:5432:5432`) | **MEDIUM** |
| Default or example credentials, keys or certificates in the image, compose or Helm values that work if the operator does not override them (admin password, session key, JWT secret) | **HIGH** |
| First visitor of a fresh install can create the admin account, and the default config listens on all interfaces | **MEDIUM** — document binding to localhost until setup is done, or require a setup token from the logs or environment |
| Code falls back to a test key or certificate committed in the repository when a mode flag is unset | **HIGH** if the fallback file ships in the release artifact, otherwise **LOW** |
| Build-time secrets baked into the public image (`docker image inspect`, `docker history`). Report names only | Track 7.2 |

These are findings for the project, not for the user's infrastructure. If the project is not the user's own, follow its security policy. Do not report the findings in public.

## Fixes, in order of preference

1. **Delete it.** Forgotten hosts, old environments and dangling DNS records.
2. **Take it off the internet.** Private network, VPN or tunnel with no public DNS record.
3. **Put identity in front of it.** An identity-aware proxy (Cloudflare Access, Google IAP, AWS Verified Access, Tailscale, or the platform's own deployment protection) that authenticates with the company IdP **before** any request reaches the app.
4. **Stop advertising it.** Use a wildcard certificate for internal names so individual hostnames do not appear in CT logs. This reduces discovery only; it is not access control.

App-level login alone is not a fix for internal tools: the app's own vulnerabilities stay reachable.

## Keep it fixed

Recommend (Track 6 covers alerts): an owner for every DNS record, removing DNS before deprovisioning the resource behind it, deployment protection as an org default for new projects, and CT log monitoring for new certificates on company domains.
