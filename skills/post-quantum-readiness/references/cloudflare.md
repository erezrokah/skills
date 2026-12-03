# Track 3: Cloudflare

Facts checked on 2026-12-03 against Cloudflare's blog and developer docs. Cloudflare turns most post-quantum features on by default, so most of this track verifies defaults and finds the places that opt out or fall back.

Applies to: `cloudflare`. Needs: zone read access (dashboard or an API token with zone settings read), Cloudflare One read access for 3.5. Without access, record `NOT CHECKED` with the dashboard path given in each section.

Source for product coverage: https://developers.cloudflare.com/ssl/post-quantum-cryptography/pqc-cloudflare-products/

## 3.1: Edge to visitors (key exchange)

Cloudflare offers `X25519MLKEM768` on every plan at no cost, only over TLS 1.3 (including HTTP/3). There is no separate post-quantum setting. `X25519Kyber768Draft00` is obsolete. Sources: https://developers.cloudflare.com/ssl/post-quantum-cryptography/ , https://blog.cloudflare.com/post-quantum-visibility/

- Read the zone's TLS 1.3 setting (`tls_1_3`: `on`, `zrt` or `off`; https://developers.cloudflare.com/ssl/edge-certificates/additional-options/tls-13/). The minimum TLS version setting also matters for 3.1-tls-legacy.
- Ask the user to confirm (or, with confirmation, probe) a hostname: `curl -s https://{host}/cdn-cgi/trace` and look for a `kex=` line. This field is observed in practice but not documented, so treat it as a hint. The client must itself support hybrid key exchange (see Track 1); a classical client always shows a classical group.
- Visibility: HTTP Traffic analytics has a TLS key exchange view, and Logpush HTTP requests carry `ClientTLSKeyExchangeGroup`. Use them to measure the share of visitor traffic that is post-quantum.

| Finding | Severity |
| --- | --- |
| `tls_1_3` is `off` on a zone | **HIGH** — no visitor can negotiate post-quantum key exchange. Fix: turn TLS 1.3 on |
| Minimum TLS version 1.0 or 1.1 | **MEDIUM** (deprecated, classical). Not a post-quantum blocker while TLS 1.3 is on |
| TLS 1.3 on | **PASS** for the Cloudflare side. Visitor share is informational |

## 3.2: Cloudflare to origin (key exchange)

Source: https://developers.cloudflare.com/ssl/origin-configuration/automatic-key-exchange/ and https://developers.cloudflare.com/ssl/post-quantum-cryptography/pqc-to-origin/

- Dashboard: **SSL/TLS → Overview → Origin connection & post-quantum encryption**.
  - **Automatic key exchange** is on by default for existing and new zones, on all plans. Cloudflare prefers `X25519MLKEM768` and falls back when the origin does not support it.
  - **Compliance requirements**: `[]` (default), `["pqh"]`, `["fips"]`, `["pqh","fips"]`. With `pqh` Cloudflare refuses classical origins (error 525); this also applies to Workers `fetch()` on the zone.
  - The exact API endpoint and field for these two controls are not in the docs this reference was built from: read them in the dashboard, or mark `NOT CHECKED`. The older origin post-quantum API (`origin_pqe`) is a no-op now; do not use it as evidence.
- Automatic key exchange only applies when the SSL mode is Full, Full (strict) or Strict, the origin negotiates TLS 1.3, and the zone does not reach the origin through a Tunnel (see 3.3).
- Origin side: the origin must support and prefer `X25519MLKEM768`. Test from a machine the user controls, after confirmation: `openssl s_client -connect {origin}:443 -groups X25519MLKEM768` with OpenSSL 3.5 or later (see Track 1). Cloudflare's docs also show `bssl client -connect {origin}:443 -curves X25519MLKEM768`. Check the origin's TLS library in Track 4 or ask.

| Finding | Severity |
| --- | --- |
| SSL mode Off or Flexible | **HIGH** — the origin leg is plaintext, quantum or not. Fix: Full (strict) |
| Automatic key exchange turned off | **HIGH** for long-lived data, **MEDIUM** otherwise |
| Origin does not offer `X25519MLKEM768` (probe or known library version) | **HIGH** for long-lived data on an internet path; **MEDIUM** if the origin is only reachable on a private interconnect |
| Origin only offers TLS 1.2 | **HIGH**, same reasoning: hybrid key exchange needs TLS 1.3 |
| Every origin supports post-quantum, compliance requirements left at `[]` | **LOW** — consider `["pqh"]` to stop silent fallback, after checking every origin and Worker subrequest target |

## 3.3: Cloudflare Tunnel

Source: https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/cloudflared-parameters/run-parameters

- Tunnel connections over QUIC use post-quantum key agreement by default and fall back to classical if that fails. `--post-quantum` (env `TUNNEL_POST_QUANTUM`) makes it strict: no fallback.
- Post-quantum key agreement is **not** supported over the `http2` protocol. `--protocol` defaults to `auto`, which falls back to `http2` when UDP is blocked.
- Read `cloudflared` config files (`config.yml`), service unit files, Kubernetes manifests and Compose files for `protocol: http2`, `--protocol http2` or `TUNNEL_TRANSPORT_PROTOCOL`. Read `cloudflared --version` for the record; the docs reviewed do not state a minimum version for post-quantum, so do not flag a version without a source.
- Ask the user whether outbound UDP 7844 is blocked on the connector hosts; if so, `auto` runs over `http2`.

| Finding | Severity |
| --- | --- |
| `protocol: http2` set explicitly | **HIGH** for long-lived data — removes post-quantum key agreement. Fix: remove it, allow UDP egress |
| `auto` with UDP egress unknown | **NOT CHECKED** — ask |
| QUIC without `--post-quantum` | **LOW** — consider strict mode once every connector is current |

## 3.4: Post-quantum authentication to origins (signatures)

Sources: https://blog.cloudflare.com/post-quantum-authentication-to-origins , https://developers.cloudflare.com/changelog/post/2026-06-17-pqc-mldsa-aop-cots/

Signatures come after key exchange. Run this only once 3.1 to 3.3 have no HIGH findings.

- **Authenticated Origin Pulls** (Cloudflare's client certificate to the origin) and **Custom Origin Trust Store** (CAs Cloudflare trusts for the origin's certificate) accept ML-DSA-44, ML-DSA-65 and ML-DSA-87. ML-DSA-44 is recommended. Both require the origin to use TLS 1.3, and certificates generated with OpenSSL 3.5 or later; Custom Origin Trust Store needs Advanced Certificate Manager and Full (strict).
- Downgrade: a classical CA still in the Custom Origin Trust Store, or an origin that still accepts a classical client certificate, keeps classical authentication working. Upload only ML-DSA CAs and have the origin require the ML-DSA client certificate once migrated.

| Finding | Severity |
| --- | --- |
| Origin certificate or AOP client certificate valid past 2030, classical only, origin carries long-lived data | **MEDIUM** — plan ML-DSA AOP/COTS |
| Otherwise classical | **LOW** |
| ML-DSA configured but classical still accepted | **LOW** — informational downgrade path |

Visitor-facing post-quantum certificates use Merkle Tree Certificates. Cloudflare plans production issuance from Q1 2027 and is applying to root programs (https://www.cloudflare.com/press/press-releases/2026/cloudflare-announces-public-certificate-authority-for-the-post-quantum-web/, https://blog.cloudflare.com/pq-ca-with-mtcs/). There is nothing to configure yet: report as **N/A** with the date, and recommend automated certificate issuance (ACME) so the switch is cheap.

## 3.5: Cloudflare One

Source: https://developers.cloudflare.com/ssl/post-quantum-cryptography/pqc-cloudflare-products/

- **Cloudflare One Client (WARP)**: post-quantum key agreement over MASQUE, on by default. MDM key `enable_post_quantum`; it requires the MASQUE tunnel protocol. Minimum client versions: 2025.5.735.1 (Windows, macOS, Linux), 1.10 (iOS), 2.4 (Android, ChromeOS). Source: https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/cloudflare-one-client/deployment/mdm-deployment/parameters/
  - Device profile or MDM file with `enable_post_quantum: false`, or tunnel protocol WireGuard instead of MASQUE → **HIGH**.
  - Client versions below the minimum (ask, or read the fleet inventory) → **HIGH**.
- **Access for Infrastructure (SSH)**: post-quantum by default with `mlkem768x25519-sha256`; the user's SSH client must offer it (Track 1).
- **IPsec (Cloudflare WAN)**: ML-KEM-768 or ML-KEM-1024 together with DH group 20 in IKEv2. The customer router must support RFC 9370 (`IKE_INTERMEDIATE`, `IKE_FOLLOWUP_KE`) and the IKEv2 ML-KEM draft, with IKEv2 fragmentation enabled. Cloudflare recommends ML-KEM-768 plus DH group 20. NULL encryption removes the protection. Sources: https://blog.cloudflare.com/post-quantum-ipsec/ , https://developers.cloudflare.com/cloudflare-wan/reference/gre-ipsec-tunnels/
  - Read the router config or ask for the IKE proposal. No additional ML-KEM key exchange → **HIGH** for long-lived data. Router firmware without RFC 9370 support → **HIGH**, with the fix being a firmware upgrade or vendor ticket; if the vendor has no release yet, **MEDIUM** (track the vendor).
  - IKE downgrade protection is in beta and needs Cloudflare to enable it for the account (https://blog.cloudflare.com/ipsec-downgrade-protection/). Report as **LOW** informational.
- **Cloudflare One Appliance**: post-quantum from version 2026.2.0, updated automatically (https://blog.cloudflare.com/post-quantum-sase). Older version pinned → **HIGH**.
- **GRE tunnels** carry no encryption at all. Traffic over GRE on the public internet → report as a classical gap (**HIGH**), recommend IPsec with ML-KEM.

## 3.6: Workers

Sources: https://blog.cloudflare.com/workers-ml-kem-ml-dsa-support/ , https://developers.cloudflare.com/workers/runtime-apis/web-crypto/

- Web Crypto in Workers supports `ML-KEM-768`, `ML-KEM-1024`, `ML-DSA-44`, `ML-DSA-65` and `ML-DSA-87` behind the compatibility flag `webcrypto_modern_algorithms`. The API follows a draft and may change.
- Only relevant when Worker code does its own public-key cryptography (signing tokens, wrapping keys, end-to-end encryption). Find it in Track 4 (`crypto.subtle.sign`, `generateKey`, `deriveBits` with `ECDH`, `X25519`, `RSA-OAEP`, `ECDSA`, `Ed25519`).
- Outbound `fetch()` from a Worker follows the zone's origin settings in 3.2.

| Finding | Severity |
| --- | --- |
| Worker encrypts data with ECDH/X25519/RSA-OAEP that is stored or must stay confidential for years | **HIGH** — move to hybrid (X25519 plus ML-KEM-768) |
| Worker signs long-lived artefacts (licences, receipts that must verify for years) with classical keys | **MEDIUM** |
| Worker signs short-lived tokens (session JWTs) | **LOW** |
