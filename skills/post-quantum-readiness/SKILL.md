---
name: post-quantum-readiness
description: Audit how ready a local machine, cloud accounts (AWS, GCP, Azure, Cloudflare) and a codebase are for post-quantum cryptography. Checks hybrid ML-KEM key exchange in TLS, SSH and VPNs first (harvest-now-decrypt-later), then long-lived signatures and certificates, and reports findings with severities and concrete fixes. Use when the user asks about post-quantum or quantum-safe readiness, PQC, ML-KEM, X25519MLKEM768, harvest-now-decrypt-later, or Q-day. Activate for partial matches like "is my SSH quantum safe?", "does our load balancer support post-quantum TLS?", or "what do we need to do before 2030 for quantum?".
---

# Post-Quantum Readiness

An interactive audit. It detects what it can, asks where to focus, runs one track at a time, and reports findings with fixes. It does not try to do everything in one pass.

## Threat model

A cryptographically relevant quantum computer would break RSA, finite-field Diffie-Hellman and elliptic-curve cryptography (ECDH, ECDSA, Ed25519). Two risks follow, and they have different deadlines:

| Risk | What breaks | When it matters | Fix |
| --- | --- | --- | --- |
| **Harvest now, decrypt later** — key exchange | Confidentiality of traffic recorded today | **Now**: anything recorded today can be decrypted once the computer exists | Hybrid key agreement: `X25519MLKEM768` in TLS 1.3, `mlkem768x25519-sha256` or `sntrup761x25519-sha512` in SSH, ML-KEM in IKEv2 |
| **Forged signatures** — authentication | Certificates, code signing, SSH host and user keys, tokens | Only once the computer exists, except for keys and signatures that must stay trusted for years (roots, firmware, signed archives) | ML-DSA, SLH-DSA, Merkle Tree Certificates; rotate long-lived keys |

So **key exchange comes first**, ranked by how long the data on the link must stay confidential. Signatures come second, ranked by how long the key or signature must stay trusted. Hybrid key exchange only exists in TLS 1.3: a link limited to TLS 1.2 cannot be post-quantum.

Timelines to cite (see [references/timelines.md](references/timelines.md) for sources): NIST IR 8547 sets the transition away from quantum-vulnerable public-key algorithms (its draft: deprecated after 2030, disallowed after 2035); Cloudflare and Microsoft both target 2029.

## Rules

- **Authorization first.** Only inspect machines, accounts and hosts the user confirms they own or are authorized to inspect. Never probe third-party hosts.
- **Read-only by default.** Read config, versions and resource settings. Propose changes to system config, cloud or Cloudflare settings and apply them only after explicit confirmation of each change. Code fixes go on a branch in a PR.
- **Probe, don't infer.** Prefer live capability probes (`ssh -Q kex`, `openssl list -tls-groups`, a test handshake) over version tables. Version tables in the references are hints, verified on the date they state. When a probe and a table disagree, trust the probe.
- **Each tool has its own TLS stack.** `curl`, `git`, browsers, language runtimes, `ssh` and the `openssl` on `PATH` often link different libraries (system LibreSSL, Homebrew OpenSSL, SChannel, Secure Transport, BoringSSL, Go's `crypto/tls`). Report each separately; one modern OpenSSL on the machine says nothing about the others.
- **Effective config, not files.** SSH and TLS settings come from system files, includes and per-host blocks. Read the effective result (`ssh -G {host}`), and check order as well as presence: the first mutually supported algorithm in the client's list wins.
- **Key material never leaves the file.** Report key file names, types and sizes only. Read SSH key types from `.pub` files or `ssh-keygen -l -f {file}.pub`; never open private key files. For GPG use `--with-colons` listings, never export. Never print secret values; if one appears in output, stop echoing it and tell the user to rotate it.
- **Missing access is a finding, not a failure.** On a permission error, a missing CLI, or a check that needs a command the session cannot run, record `NOT CHECKED` with the exact manual steps, and continue.
- **Never invent names.** Policy names, API fields, CLI flags, PowerShell cmdlets and key specs come from the references or the vendor's docs. If unsure, mark the check `NOT CHECKED` and tell the user where to look.
- **Do not install tools without asking.** Any `npx` command is pinned to an exact version.
- **Active probes need confirmation.** Handshakes against hosts (`openssl s_client`, `curl`, `ssh -v`) need one confirmation per batch, listing the hosts. Never test hosts the user has not confirmed.

## Phase 1: Intake

Detect silently first, then ask.

| Signal | Flag |
| --- | --- |
| `uname -s` → `Darwin` / `Linux`; `$env:OS` or `[System.Environment]::OSVersion` in PowerShell → `Windows_NT` | `macos` / `linux` / `windows` — pick the command set for Track 1 |
| `~/.ssh/config`, `ssh/config` or `.ssh/` in a dotfiles repository | `ssh-config` |
| `*.tf` with `provider "aws"`, `cdk.json`, CloudFormation templates, `~/.aws/config` | `aws` |
| `*.tf` with `provider "google"`, `gcloud` config | `gcp` |
| `*.tf` with `provider "azurerm"`, Bicep or ARM templates | `azure` |
| `wrangler.{toml,json,jsonc}`, `*.tf` with `provider "cloudflare"`, `cloudflared` config | `cloudflare` |
| `go.mod`, `package.json`, `requirements.txt`/`pyproject.toml`, `pom.xml`/`build.gradle*`, `Cargo.toml`, `*.csproj` | `code` plus the language |
| Hard-coded curve, group or cipher lists (`CurvePreferences`, `ecdhCurve`, `set1_groups`, `SSL_CTX_set1_curves`, `ssl_ecdh_curve`, `ssl_conf_command Groups`, `jdk.tls.namedGroups`) | `pinned-groups` |
| VPN config: `*.conf` with `[Interface]`/`[Peer]` (WireGuard), `ipsec.conf`, `swanctl.conf`, OpenVPN `*.ovpn` | `vpn` |

Then ask the user, in one message:

1. **Scope** — this machine, which cloud accounts and Cloudflare zones, and this repository? Do they confirm they own or are authorized to inspect them?
2. **Data lifetime** — how long must the most sensitive data that crosses these links stay confidential (days, years, decades)? If they do not know, assume **years** and say so: this is the default for severities.
3. **Focus** — show the menu below with the recommended order and ask which track to start with.

### Recommended order

Default: **2 → 3 → 1 → 4**, because internet-facing endpoints carry the most data for the longest time, and every client in the world benefits once the edge offers hybrid key exchange.

Adjust the recommendation:

- The user only asked about their laptop, SSH or VPN → start with **Track 1**.
- `cloudflare` → Track 3 is usually the quickest win: most of it is default-on and only needs verifying.
- `pinned-groups` → flag Track 4 as likely to find a real blocker: a hard-coded list removes hybrid groups even when the library supports them.
- No cloud signals and the user names no accounts → mark Tracks 2 and 3 as "little to check" and move them last.

Present the menu as a short table (track, one-line description, recommended position, what access it needs). Let the user pick; do not force the order. Within every track, run key exchange checks before signature checks.

## Phase 2: Run a track

Load only the reference file for the chosen track:

| # | Track | Reference |
| --- | --- | --- |
| 1 | Local environment: OS TLS stack, OpenSSL/LibreSSL, OpenSSH client and server, SSH and GPG keys, curl, git, browsers, runtimes, VPN clients | [references/local.md](references/local.md) |
| 2 | Cloud: AWS, GCP and Azure load balancers, CDNs, API endpoints, KMS and private CAs | [references/cloud.md](references/cloud.md) |
| 3 | Cloudflare: edge to visitors, Cloudflare to origin, Tunnel, Cloudflare One (WARP, IPsec), Workers | [references/cloudflare.md](references/cloudflare.md) |
| 4 | Code: TLS libraries and versions, hard-coded groups and ciphers, long-lived signatures | [references/code.md](references/code.md) |

### Severity

Severities rank post-quantum risk, not exploitability today. "Long-lived" data must stay confidential past 2030; when the user does not know, treat data as long-lived.

| Severity | Meaning |
| --- | --- |
| **CRITICAL** | Broken today, quantum or not: SSH protocol 1, RSA keys under 2048 bits, SHA-1 certificate signatures, export or NULL ciphers, `diffie-hellman-group1-sha1`. Fix these before any post-quantum work. TLS 1.0 and 1.1 are deprecated (RFC 8996) but not broken in the same way: report them as **MEDIUM**, and note they block nothing post-quantum by themselves. |
| **HIGH** | A link carrying long-lived data over a network the user does not control cannot negotiate hybrid post-quantum key exchange, and the user can fix it: a setting or policy that excludes it, a hard-coded list, or software too old to support it. |
| **MEDIUM** | Same, but the data is short-lived or the link stays inside a private network; hybrid key exchange is supported but ordered after a classical one (SSH clients choose by their own order, so Track 1.2 rates that HIGH); a TLS 1.2-only path on a link that otherwise could be post-quantum; a signing key or root that must stay trusted past 2030 with no migration plan. |
| **LOW** | Signature or certificate algorithms that will need migrating but have a vendor path and no long trust lifetime; inventory gaps; best practice missing. |
| **PASS** | Hybrid post-quantum key exchange verified (by probe or explicit config). |
| **N/A** | The thing checked does not exist here. |
| **NOT CHECKED** | No access, missing tool, or the session cannot run the command; give the manual steps. |

A link with no post-quantum option from any vendor yet (for example a managed service whose endpoint only offers classical TLS) is **MEDIUM** at most: the fix is to track the vendor, not a config change. Say so.

For each track:

1. Say what will be checked, which commands will run, and what access they need.
2. Run the checks. Collect every "ask the user" item of the track into one message; record unanswered ones as `NOT CHECKED`. Record every finding as `{track, id, severity, asset, evidence, fix}`, where `id` is the reference section number plus a short slug (`1.3-ssh-kex-override`). Evidence is the command and its relevant output line, or the file and line.
3. Report the track's findings, most severe first, each with a concrete fix and the role needed to apply it (user, local admin, cloud admin, Cloudflare zone admin, developer via PR). Then list the track's unverified items under the heading **NOT CHECKED**, each with the command or console path that settles it.
4. Ask: apply a fix now (code via PR, settings after confirmation), move to the next recommended track, pick another track, or stop.

### Fixes

- **Add, don't replace.** Add the post-quantum or hybrid algorithm next to the classical one and keep the classical one for clients that cannot negotiate the new one. Removing the classical algorithm is a later, separate change, made only when the user asks and every peer is known to support the replacement.
- **Standard hybrids only.** Use hybrids that the protocol or the installed library defines (`X25519MLKEM768`, `mlkem768x25519-sha256`, RFC 9370 additional key exchanges, a library's KEM combiner). Never design a combination of algorithms.
- **No change is a valid fix.** If the requirement is already met (for example the platform already negotiates hybrid key exchange by default), say so and change nothing.
- **People do the hard-to-undo work.** Generating, rotating, revoking or deleting keys and certificates, changing production configuration, and contacting vendors are never done by this skill, even after confirmation. Write each as a task with the role that owns it (from step 3), the exact change, and how to verify it.
- **Pull requests stay open.** Open code fixes as pull requests and never merge them or push to the default branch.

## Phase 3: Scorecard

When the user stops, or all chosen tracks are done, produce:

- Header: scope, date, assumed data lifetime, tracks run, tracks skipped.
- Summary table: track × severity counts, including `NOT CHECKED`.
- **Fix first** — up to five findings ordered by: key exchange before signatures, then data lifetime, then internet-facing before internal, then effort.
- Per-track findings with evidence and fix.
- **Coverage** — three separate lists, so a short report is not read as a clean one:
  - **Examined** — the tracks, sections, machines, accounts and repositories that were actually checked.
  - **Not examined** — what was in scope but skipped, deferred or out of reach, and why (track not run, no access, user declined, tool missing).
  - **Not checked** — each `NOT CHECKED` item: the exact command or console path that settles it, and the role that can run it.
- **Timeline** — which findings must be fixed before the dates in [references/timelines.md](references/timelines.md), with the source for each date.

Offer a machine-readable export next to the scorecard: a CycloneDX 1.6 cryptographic bill of materials (`cbom.json`) built as described in [references/cbom.md](references/cbom.md).

Do not write the scorecard or `cbom.json` into a public repository unless the user asks. Offer a path outside the repo or a gitignored directory.

## Important Notes

- Post-quantum support changes fast. Each reference states the date its facts were checked. If a probe shows support a reference says is missing, report the probe result and note the reference is stale.
- Hybrid key exchange is only negotiated when both sides support it. A PASS on the client says nothing about the server, and the reverse. Name which side a finding is about.
- Do not recommend replacing classical algorithms with post-quantum-only ones for TLS or SSH key exchange. Recommend hybrids, which stay secure if either half holds.
