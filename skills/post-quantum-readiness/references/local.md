# Track 1: Local environment

Facts checked on 2026-12-03. Probe first; use the version tables only to explain a probe result or when a probe cannot run.

Applies to: every machine in scope. Needs: a shell on the machine (bash/zsh on macOS and Linux, PowerShell on Windows). Commands are read-only. If the session cannot run commands (for example only file tools are allowed), review config files in the workspace and record every probe below as `NOT CHECKED` with the command to run.

Detect the OS first: `uname -s` (`Darwin`, `Linux`) or, in PowerShell, `[System.Environment]::OSVersion`. On Windows also record the build: `[System.Environment]::OSVersion.Version` or `Get-ComputerInfo -Property OsName,OsBuildNumber`.

## 1.1: TLS libraries on the machine

Each tool links its own TLS library. Inventory them; do not stop at the first `openssl`.

| OS | Commands |
| --- | --- |
| macOS | `which -a openssl`, then `{path} version` for each. `/usr/bin/openssl` is LibreSSL; Homebrew or MacPorts may add OpenSSL. `curl -V` (first line shows the TLS backend) |
| Linux | `openssl version`, `curl -V`, package manager version of the system OpenSSL (`dpkg -s openssl`, `rpm -q openssl`). On RHEL-family systems also `update-crypto-policies --show` |
| Windows | `Get-TlsEccCurve` (Schannel groups, in order), `curl.exe -V`, `openssl version` if Git for Windows or another OpenSSL is on `PATH` |

Probe what a library supports (OpenSSL 3.x): `openssl list -tls-groups` and `openssl list -kem-algorithms`. Look for `X25519MLKEM768`.

| Library | Hybrid TLS key exchange | Source |
| --- | --- | --- |
| OpenSSL | 3.5.0 and later: ML-KEM, ML-DSA, SLH-DSA; the default TLS 1.3 groups prefer `X25519MLKEM768` | https://openssl-library.org/news/openssl-3.5-notes/ |
| LibreSSL | 4.3.0 added `X25519MLKEM768` in TLS; 4.4.0 prefers it in libtls. Earlier versions (macOS ships 3.3.6) have none | https://www.libressl.org/releases.html |
| Schannel (Windows) | Hybrid groups GA on Windows 11 24H2/25H2 and Windows Server 2025 with the 2026 updates, **not enabled by default**: `Enable-TlsEccCurve -Name "X25519_MLKEM768" -Position 0` (Group Policy can override) | https://techcommunity.microsoft.com/blog/post-quantum-crypto-tech-blog/windows-tls-1-3-and-post-quantum-crypto-faq/4556389 |
| BoringSSL (Chrome, many Google and Cloudflare tools) | Supports `X25519MLKEM768`; versions are not numbered, so probe the client or check the product's own release notes | https://boringssl.googlesource.com/boringssl/ |
| Apple (URLSession, Network.framework) | iOS 26, macOS Tahoe 26 and later advertise hybrid key exchange in TLS 1.3 automatically. Probe with `nscurl --tls-diagnostics https://{host}` | https://support.apple.com/en-us/122756 |

Test a host the user confirmed (one confirmation per batch of hosts):

- OpenSSL 3.5+: `openssl s_client -connect {host}:443 -groups X25519MLKEM768 -brief </dev/null`. Success shows `Negotiated TLS1.3 group: X25519MLKEM768`; a handshake failure means the server does not offer it.
- macOS: `nscurl --tls-diagnostics https://{host}` shows the negotiated key exchange group.

| Finding | Severity |
| --- | --- |
| Schannel on a Windows build that supports hybrid groups, `X25519_MLKEM768` not enabled | **HIGH** if the machine moves long-lived data over the internet with Schannel clients (Edge is not affected, see 1.4), else **MEDIUM**. Fix: `Enable-TlsEccCurve` as above, or the matching Group Policy |
| Windows build without hybrid Schannel support | **MEDIUM** — install the cumulative update listed in the FAQ |
| Only an OpenSSL older than 3.5 or a LibreSSL older than 4.3 on `PATH`, used by scripts or services | **MEDIUM** (tooling); **HIGH** when a server or a long-lived data pipeline on this machine links it |
| `update-crypto-policies --show` set to a policy that excludes ML-KEM, on a system where `DEFAULT` includes it | **HIGH**. Do not guess policy names: read `man update-crypto-policies` and the distribution's docs |

## 1.2: OpenSSH client (key exchange)

Source: https://www.openssh.org/pq.html and https://www.openssh.org/releasenotes.html

| OpenSSH version | Post-quantum key exchange |
| --- | --- |
| 9.0 | `sntrup761x25519-sha512@openssh.com` default |
| 9.9 | adds `mlkem768x25519-sha256` |
| 10.0 | `mlkem768x25519-sha256` default |
| 10.1 | client warns when a connection does not use post-quantum key exchange (`WarnWeakCrypto`, default on) |
| 10.6 | `WarnWeakCrypto` added to `sshd_config`, logging clients without post-quantum key exchange |

Checks, in order:

1. `ssh -V` — version and the crypto library.
2. `ssh -Q kex` — supported key exchanges. Post-quantum ones: `mlkem768x25519-sha256`, `sntrup761x25519-sha512` (and the `@openssh.com` alias), and any other `mlkem*` entry the probe lists.
3. Effective config for a generic host and each named host in `~/.ssh/config`: `ssh -G {host} | grep -i -E '^kexalgorithms|^warnweakcrypto'`. This includes system files (`/etc/ssh/ssh_config`, `/etc/ssh/ssh_config.d/*`, anything they `Include`).
   - Read `KexAlgorithms` modifiers: `+` appends, `-` removes, `^` puts entries first. A system file that prepends a classical algorithm (`KexAlgorithms ^ecdh-sha2-nistp256`) makes it the client's first choice; the first algorithm in the client's list that the server also supports wins, so every connection to a server that supports both ends up classical.
   - Find where an override comes from: `grep -rn -i kexalgorithms ~/.ssh/config /etc/ssh/ssh_config /etc/ssh/ssh_config.d/` and follow `Include` lines.
4. `WarnWeakCrypto no` or `no-pq-kex` hides the warning that would reveal a classical connection.

On Windows: `ssh -V` and `ssh -Q kex` in PowerShell work the same; config is `$env:USERPROFILE\.ssh\config` and `$env:ProgramData\ssh\ssh_config`. The inbox OpenSSH may lag upstream; Microsoft documents how to upgrade it: https://learn.microsoft.com/en-us/troubleshoot/windows-server/system-management-components/upgrade-in-box-openssh-to-latest-openssh-release

| Finding | Severity |
| --- | --- |
| A `KexAlgorithms` line (user or system) that leaves out every post-quantum key exchange | **HIGH** — fix: remove the line, or put `mlkem768x25519-sha256,sntrup761x25519-sha512` first |
| Post-quantum key exchange present but a classical one is ordered first | **HIGH** when the classical one is widely supported (`curve25519-sha256`, `ecdh-sha2-nistp256`): the client's first choice wins, so nearly every server negotiates it. **MEDIUM** when it is rare. Same fix; for a system file the user cannot edit, a `Host *` block in `~/.ssh/config` with `KexAlgorithms ^mlkem768x25519-sha256,sntrup761x25519-sha512` puts them back in front |
| OpenSSH older than 9.0 | **HIGH** — upgrade |
| OpenSSH 9.0 to 9.8 (sntrup only) | **PASS** for key exchange; **LOW** note to upgrade for ML-KEM |
| `WarnWeakCrypto` turned off | **LOW** |

## 1.3: OpenSSH servers the user runs

On servers in scope, with confirmation: `sudo sshd -T | grep -i -E '^kexalgorithms|^warnweakcrypto'` (needs root). From a client with OpenSSH 10.1 or later, a connection without post-quantum key exchange prints `WARNING: connection is not using a post-quantum key exchange algorithm`; `ssh -v {host}` shows the negotiated `kex:` line.

| Finding | Severity |
| --- | --- |
| Server `KexAlgorithms` without a post-quantum entry, or OpenSSH older than 9.0 | **HIGH** — SSH sessions often carry secrets and deploy keys |
| Managed SFTP or bastion service that has no post-quantum option | **MEDIUM**, track the vendor (see Track 2 for AWS Transfer Family) |

## 1.4: Browsers, curl and git

| Client | Default hybrid key exchange | Source |
| --- | --- | --- |
| Chrome | 131 and later (`X25519MLKEM768`) | https://security.googleblog.com/2024/09/a-new-path-for-kyber-on-web.html |
| Edge | On by default; the `PostQuantumKeyAgreementEnabled` policy was removed in 147 | https://learn.microsoft.com/en-us/deployedge/microsoft-edge-browser-policies/postquantumkeyagreementenabled |
| Firefox | 132 and later; enterprise policy `PostQuantumKeyAgreementEnabled` can turn it off | https://firefox-admin-docs.mozilla.org/reference/policies/postquantumkeyagreementenabled/ |
| Safari | Follows the OS (macOS/iOS 26 and later) | https://support.apple.com/en-us/122756 |

- Browser check: the user opens https://pq.cloudflareresearch.com/ or https://radar.cloudflare.com/post-quantum in each browser, or DevTools → Security, which shows the key exchange group.
- Managed browsers: an enterprise policy that disables post-quantum key agreement → **HIGH**. On Chrome: `chrome://policy`; Firefox: `about:policies`.
- Outdated browser (below the versions above) → **HIGH**.
- **curl**: the backend in `curl -V` decides. With OpenSSL 3.5+ curl uses OpenSSL's default groups. `--curves` (or `curves` in `.curlrc`) replaces them; a list without `X25519MLKEM768` → **MEDIUM**. `/usr/bin/curl` on macOS links LibreSSL/Secure Transport and is classical → **LOW** for interactive use, **MEDIUM** if scripts move long-lived data with it.
- **git**: HTTPS uses libcurl, so it inherits curl's backend; on Windows `git config --get http.sslBackend` (`openssl` or `schannel`). SSH remotes use the OpenSSH client from 1.2.

## 1.5: Language runtimes and SDKs on the machine

Record versions (`go version`, `node -v`, `java -version`, `python3 -c 'import ssl; print(ssl.OPENSSL_VERSION)'`). Defaults:

| Runtime | Hybrid TLS key exchange by default | Source |
| --- | --- | --- |
| Go | 1.24 and later, when `Config.CurvePreferences` is nil; `GODEBUG=tlsmlkem=0` turns it off | https://go.dev/doc/go1.24 |
| Node.js | Versions bundling OpenSSL 3.5 (24.5.0+, 22.20.0+) | https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V24.md |
| Java | JDK 27 (JEP 527); `jdk.tls.namedGroups` overrides | https://openjdk.org/jeps/527 |
| Python | The OpenSSL it links (`ssl.OPENSSL_VERSION`) | — |
| rustls | 0.23.27 and later prefer post-quantum key exchange | https://github.com/rustls/rustls/releases/tag/v%2F0.23.27 |

- `GODEBUG` containing `tlsmlkem=0`, or `jdk.tls.namedGroups` without `X25519MLKEM768`, in shell profiles or service units → **HIGH**.
- Code-level pins belong to Track 4.

## 1.6: Keys on the machine (signatures, after key exchange)

Names and types only. Never open private key files, never print key bodies.

- SSH: `for f in ~/.ssh/*.pub; do ssh-keygen -l -f "$f"; done` prints bits, fingerprint, comment and the type in parentheses (`(ED25519)`, `(RSA)`, `(ECDSA)`). On Windows: `Get-ChildItem $env:USERPROFILE\.ssh\*.pub | ForEach-Object { ssh-keygen -l -f $_.FullName }`.
- OpenSSH post-quantum signatures: 10.4 added an experimental hybrid ML-DSA-44 + Ed25519 scheme; 10.6 enabled it as `ssh-mldsa44-ed25519` (keys from the experimental version must be regenerated). Probe with `ssh -Q key | grep -i mldsa`. Source: https://www.openssh.org/txt/release-10.6
- GPG: `gpg --list-keys --with-colons` and `gpg --list-secret-keys --with-colons`; field 4 is the algorithm number, field 17 the curve (composite keys show both names joined by `_`). Format: https://github.com/gpg/gnupg/blob/master/doc/DETAILS. GnuPG 2.5 supports composite ML-KEM encryption keys; RFC 9980 is the OpenPGP post-quantum standard (https://datatracker.ietf.org/doc/html/rfc9980).

| Finding | Severity |
| --- | --- |
| RSA key under 2048 bits, or `ssh-dss` | **CRITICAL** (broken today) |
| GPG encryption subkey (RSA, ECDH/Curve25519) protecting files or mail that must stay confidential for years | **HIGH** — this is harvest-now-decrypt-later: anything encrypted to it and captured can be decrypted later. Fix: a GnuPG 2.5 composite ML-KEM subkey, once every correspondent's client supports it |
| SSH user or host keys (Ed25519, ECDSA, RSA ≥ 2048) | **LOW** — authentication only; forging needs a quantum computer at login time. Plan `ssh-mldsa44-ed25519` once both clients and servers run OpenSSH 10.6 or later |
| GPG signing key used for releases that must verify for years | **MEDIUM** — plan a post-quantum or composite signing key |

## 1.7: VPN clients

- **WireGuard**: no post-quantum key exchange in the protocol. The optional pre-shared key (`PresharedKey` in `[Peer]`) is mixed into the handshake and is the documented post-quantum mitigation (https://www.wireguard.com/protocol/). Read configs (`/etc/wireguard/*.conf`, `wg show` needs root) for `PresharedKey`, without printing its value. A tunnel carrying long-lived data without one → **HIGH**; the fix is a per-peer random PSK distributed out of band.
- **Cloudflare One Client (WARP)**: see Track 3.5.
- **IPsec (strongSwan and others)**: post-quantum needs RFC 9370 additional key exchanges with ML-KEM. Read the IKE proposals; if the client or server has no ML-KEM option, **MEDIUM** (track the vendor); if it has one and it is not configured, **HIGH**.
- **Other VPN clients**: ask the vendor's documented post-quantum status. Do not guess → `NOT CHECKED`.
