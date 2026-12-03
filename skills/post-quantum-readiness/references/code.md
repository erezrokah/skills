# Track 4: Code

Facts checked on 2026-12-03. Optional track: it finds code that blocks hybrid key exchange even after the platform supports it, and classical cryptography that protects data or signatures for years.

Applies to: `code`. Needs: read access to the repository. Fixes go on a branch in a PR.

Search the whole repository, including infrastructure config (`nginx.conf`, `haproxy.cfg`, `Caddyfile`, Envoy and Traefik config, Helm values, Dockerfiles), not only application code. Skip vendored dependencies and test fixtures unless the app loads them at runtime.

## 4.1: TLS libraries and runtime versions

Read versions from lockfiles and build files, not from the local machine.

| Stack | Hybrid TLS key exchange by default from | Where to read the version |
| --- | --- | --- |
| Go `crypto/tls` | Go 1.24 (when `CurvePreferences` is nil) | `go` and `toolchain` lines in `go.mod`; the Go version in Dockerfiles and CI |
| Node.js | 24.5.0 / 22.20.0 (bundled OpenSSL 3.5) | `engines.node`, `.nvmrc`, `.node-version`, Docker base image |
| Java (JSSE) | JDK 27 (JEP 527) | `maven.compiler.release`, Gradle toolchain, Docker base image |
| Python, Ruby, PHP | The system OpenSSL, 3.5 or later | Docker base image and its OpenSSL package |
| rustls | 0.23.27 | `Cargo.lock` |
| OpenSSL linked directly (C, C++, nginx, HAProxy) | 3.5.0 | Docker base image packages, build scripts |
| AWS SDKs | See Track 2.3 | Lockfiles |

Sources: https://go.dev/doc/go1.24 , https://openjdk.org/jeps/527 , https://github.com/rustls/rustls/releases/tag/v%2F0.23.27 , https://openssl-library.org/news/openssl-3.5-notes/ , https://developers.cloudflare.com/ssl/post-quantum-cryptography/pqc-support/

A version below the threshold on a service that terminates or originates TLS carrying long-lived data → **HIGH**; for other services → **MEDIUM**. A Docker base image is often the real constraint: an image on an old distribution release pins an old OpenSSL even when the language is current.

## 4.2: Hard-coded groups and curves (key exchange blockers)

A hard-coded list replaces the library default and silently drops hybrid groups. Search for:

| Stack | Pattern | Post-quantum fix |
| --- | --- | --- |
| Go | `CurvePreferences:` | Remove it, or put `tls.X25519MLKEM768` first (Go 1.24+) |
| Node.js | `ecdhCurve`, `--tls-cipher-list`, `tls.DEFAULT_ECDH_CURVE` | Remove it, or include `X25519MLKEM768` (Node with OpenSSL 3.5+) |
| Java | `jdk.tls.namedGroups`, `SSLParameters.setNamedGroups` | Remove it, or put `X25519MLKEM768` first (JDK 27+) |
| Python | `set_ecdh_curve`, `SSLContext` with custom groups | Remove it (uses OpenSSL defaults) |
| OpenSSL C API | `SSL_CTX_set1_groups`, `SSL_CTX_set1_groups_list`, `SSL_CTX_set1_curves`, `SSL_set1_groups` | Remove it, or include `X25519MLKEM768` |
| nginx | `ssl_ecdh_curve`, `ssl_conf_command Groups` | Remove it, or start the list with `X25519MLKEM768` (nginx built against OpenSSL 3.5+) |
| HAProxy | `curves`, `ssl-default-bind-curves` | Include `X25519MLKEM768` (with a TLS library that supports it) |
| curl invocations | `--curves` | Include `X25519MLKEM768` |
| Rust (rustls) | custom `kx_groups` in a crypto provider | Include `X25519MLKEM768` |

Also look for:

- `MaxVersion: tls.VersionTLS12`, `ssl_protocols TLSv1.2;` without `TLSv1.3`, `PROTOCOL_TLSv1_2`, `TLSv1_2_method`: hybrid key exchange needs TLS 1.3.
- `GODEBUG=tlsmlkem=0` or `//go:debug tlsmlkem=0`.

Use exact names from the library's documentation for the version in the lockfile. If a constant or option name is not in the docs for that version, report the finding with "remove the pin" as the fix instead of guessing a name.

| Finding | Severity |
| --- | --- |
| Hard-coded group list without a hybrid group on a server or client carrying long-lived data over the internet | **HIGH** |
| Same, internal traffic or short-lived data | **MEDIUM** |
| TLS 1.3 disabled by a maximum version pin | **HIGH**, same reasoning |
| Hybrid group present but not first | **MEDIUM** |
| A pin in tests or examples only | **LOW** |

## 4.3: Application-level public-key encryption (harvest-now-decrypt-later at rest)

Data the code encrypts with a public key and stores or sends is exposed exactly like recorded traffic. Search for:

- RSA encryption: `RSA_PKCS1_OAEP`, `RSA-OAEP`, `rsa.EncryptOAEP`, `Cipher.getInstance("RSA/`, `publicEncrypt`, `PKCS1_OAEP`.
- ECDH / X25519 key agreement to derive storage or message keys: `ecdh`, `X25519`, `crypto.subtle.deriveBits`, `ECIES`, `nacl.box`, `crypto_box`, `sealedbox`, HPKE with classical KEMs (`DHKEM(X25519`).
- JWE with `RSA-OAEP*` or `ECDH-ES*` `alg` values.
- Age, PGP or envelope encryption with classical recipients.

| Finding | Severity |
| --- | --- |
| Classical public-key encryption of data that must stay confidential for years (backups, health or financial records, end-to-end messages, escrowed keys) | **HIGH** — move to a hybrid KEM (X25519 + ML-KEM-768, for example X-Wing or HPKE with an ML-KEM hybrid) or to symmetric encryption with keys from a KMS |
| Same for short-lived data | **LOW** |
| Symmetric encryption (AES-256-GCM, ChaCha20-Poly1305) | **PASS** |

Use the KMS options in Track 2.8 and the Workers APIs in Track 3.6 for library-free migration paths.

## 4.4: Long-lived signatures (after key exchange)

Search for signing: `rsa.SignPKCS1v15`, `rsa.SignPSS`, `ecdsa.Sign`, `ed25519.Sign`, `crypto.sign`, `Signature.getInstance`, `jwt.sign` with `RS*`/`PS*`/`ES*`/`EdDSA`, `cosign`, `gpg --sign`, `codesign`, `signtool`, `jarsigner`.

Classify each by how long the signature must stay trusted:

| Use | Severity |
| --- | --- |
| Firmware, software update, release or licence signatures that devices verify for years; root CA keys valid past 2030 | **MEDIUM** — plan ML-DSA or a composite/dual signature; the verifier side (devices, clients) usually takes longest to update |
| Document or audit-log signatures that must prove integrity for years | **MEDIUM** |
| Session tokens, short-lived JWTs, TLS certificates under 400 days | **LOW** — swap when the platform supports it |
| Certificate signatures with SHA-1, or RSA keys under 2048 bits | **CRITICAL** (broken today) |

Recommend crypto agility in passing: algorithm identifiers in signed formats, key IDs, and configuration-driven algorithm choice make the later migration a config change.
