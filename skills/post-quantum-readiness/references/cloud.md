# Track 2: Cloud (AWS, GCP, Azure)

Facts checked on 2026-12-03 against the providers' own docs. Cloud providers ship post-quantum key exchange at different speeds and with different defaults: often on in the console, off in the API and IaC defaults. Read both the live resources and the IaC.

Applies to: `aws`, `gcp`, `azure`. Needs: read-only cloud access (`aws`, `gcloud`, `az` CLIs signed in to the confirmed accounts) for live checks; IaC files alone are enough for the IaC half. Without access, review IaC only and mark live checks `NOT CHECKED` with the command to run.

Read IaC first: Terraform, CloudFormation/CDK, Bicep/ARM. An IaC resource that leaves a TLS policy unset gets the API default, which is often not post-quantum; say so explicitly instead of reporting "no policy".

## 2.1: AWS load balancers (key exchange)

Source: https://docs.aws.amazon.com/elasticloadbalancing/latest/application/describe-ssl-policies.html (ALB), https://docs.aws.amazon.com/elasticloadbalancing/latest/network/describe-ssl-policies.html (NLB)

- "Security policies with PQ in their names offer hybrid post-quantum key exchange." The groups are `X25519MLKEM768`, `SecP256r1MLKEM768` and `SecP384r1MLKEM1024`, on TLS 1.3 connections only.
- Recommended: `ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09`, or `ELBSecurityPolicy-TLS13-1-2-Res-FIPS-PQ-2025-09` where FIPS is required. Other PQ policies: `ELBSecurityPolicy-TLS13-1-3-PQ-2025-09`, `ELBSecurityPolicy-TLS13-1-2-PQ-2025-09`, `ELBSecurityPolicy-TLS13-1-2-Ext1-PQ-2025-09`, `ELBSecurityPolicy-TLS13-1-2-Ext2-PQ-2025-09`, `ELBSecurityPolicy-TLS13-1-0-PQ-2025-09`, and `-FIPS-PQ-` variants.
- Defaults: the console default is `ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09`. The CLI, CloudFormation and CDK default is `ELBSecurityPolicy-2016-08`, which is not post-quantum (and allows TLS 1.0). Terraform `aws_lb_listener.ssl_policy` also defaults to `ELBSecurityPolicy-2016-08`.
- Live: `aws elbv2 describe-load-balancers` then `aws elbv2 describe-listeners --load-balancer-arn {arn} --query 'Listeners[?Protocol==`HTTPS` || Protocol==`TLS`].[ListenerArn,SslPolicy]'`.
- IaC: `aws_lb_listener` / `aws_alb_listener` with `protocol = "HTTPS"` or `"TLS"` → `ssl_policy`; CloudFormation `AWS::ElasticLoadBalancingV2::Listener` → `SslPolicy`.
- Verification: ALB connection logs and NLB access logs record the key exchange used.
- Classic Load Balancer: AWS states no post-quantum plan. Migrate to ALB or NLB.

| Finding | Severity |
| --- | --- |
| HTTPS/TLS listener on an internet-facing load balancer with a policy without `PQ` in its name, or no policy set in IaC | **HIGH** for long-lived data, **MEDIUM** otherwise. Fix: `ssl_policy = "ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09"` |
| Policy allows TLS 1.0 or 1.1 (for example `ELBSecurityPolicy-2016-08`) | **MEDIUM** (deprecated, classical), reported alongside the PQ finding; the recommended PQ policy fixes both |
| Internal load balancer without a PQ policy | **MEDIUM** |
| Classic Load Balancer serving HTTPS | **HIGH** for long-lived data — no post-quantum path |
| Policy name contains `PQ` | **PASS** |

## 2.2: AWS CloudFront, API Gateway and Transfer Family

- **CloudFront to viewers**: "PQC support is available on all existing security policies by default" (`X25519MLKEM768`, `SecP256r1MLKEM768`, TLS 1.3 only). Source: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/secure-connections-supported-viewer-protocols-ciphers.html. `minimum_protocol_version` does not control post-quantum, but a TLS 1.0/1.1 minimum is a classical finding.
- **CloudFront to origin**: not post-quantum yet; the origin curves are `prime256v1`, `secp384r1` and `X25519` (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/secure-connections-supported-ciphers-cloudfront-to-origin.html). Report as **MEDIUM** (no vendor option; track AWS) when the origin path crosses the internet with long-lived data, and suggest keeping the origin path off the public internet where the architecture allows it.
- **API Gateway** (REST APIs, regional and private only): post-quantum is opt-in through `SecurityPolicy_TLS13_1_2_PQ_2025_09`, `SecurityPolicy_TLS13_1_2_PFS_PQ_2025_09` or `SecurityPolicy_TLS13_1_2_FIPS_PFS_PQ_2025_09`. Edge-optimized APIs have no PQ policy. Source: https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-security-policies-list.html. In Terraform, `aws_api_gateway_domain_name.security_policy`; `SecurityPolicy_*` values also need `endpoint_access_mode`. Policy without `PQ` on a domain serving long-lived data → **HIGH**; edge-optimized → **MEDIUM** (no option; suggest a regional endpoint behind CloudFront).
- **Transfer Family (SFTP)**: post-quantum policies `TransferSecurityPolicy-2025-03` and `TransferSecurityPolicy-FIPS-2025-03` (key exchanges `mlkem768x25519-sha256`, `mlkem768nistp256-sha256`, `mlkem1024nistp384-sha384`). Terraform `aws_transfer_server.security_policy_name` defaults to `TransferSecurityPolicy-2018-11`, which is not post-quantum. Source: https://docs.aws.amazon.com/transfer/latest/userguide/post-quantum-security-policies.html. SFTP usually moves long-lived files → **HIGH**.

## 2.3: AWS service endpoints and SDKs (client side)

AWS service endpoints (KMS, ACM, Secrets Manager, S3, STS, IAM, Private CA and others) offer hybrid ML-KEM to clients that ask for it. Whether a call is post-quantum depends on the client. Source: https://aws.amazon.com/security/post-quantum-cryptography/aws-pq-readiness-confidentiality/ and https://docs.aws.amazon.com/sdkref/latest/guide/pqtls-details.html

- On by default: Go 1.24+, Node.js 22.20+ / 24.9.0+, Rust crates released after 2025-08-29, Kotlin 1.5.78+ on Linux, browsers that support it.
- Java v2: `AwsCrtHttpClient` from 2.35.11 (earlier versions need `postQuantumTlsEnabled(true)`).
- Python (boto3), PHP, Ruby, .NET on Linux and the AWS CLI use the system OpenSSL: post-quantum only with OpenSSL 3.5 or later. AWS CLI v2.34.54+ on Linux bundles OpenSSL 3.5.
- No plans: SDK for Swift, SDK for SAP ABAP, Tools for Windows PowerShell.
- Verify a workload in CloudTrail: `tlsDetails.keyExchange` shows `X25519MLKEM768` or `SecP256r1MLKEM768` (https://docs.aws.amazon.com/kms/latest/developerguide/pqtls-how-to.html).

Severity: an SDK client that fetches secrets or keys (Secrets Manager, KMS) without post-quantum key exchange over the internet → **HIGH** (secrets are long-lived by nature); inside a VPC endpoint → **MEDIUM**. Cross-reference SDK versions with Track 4.

## 2.4: AWS VPN

Site-to-Site VPN supports additional IKEv2 key exchanges per RFC 9370 with ML-KEM-512/768/1024 (methods 35, 36, 37). The default is none. Source: https://docs.aws.amazon.com/vpn/latest/s2svpn/tunnel-configure.html. The API field and Terraform argument names were not verified: read the tunnel options in the console (**VPN connection → Tunnel details**) or `aws ec2 describe-vpn-connections` output, and do not guess a field name. No additional key exchange on a tunnel carrying long-lived data → **HIGH**.

## 2.5: GCP load balancers

Source: https://docs.cloud.google.com/load-balancing/docs/post-quantum-tls , https://docs.cloud.google.com/compute/docs/reference/rest/v1/sslPolicies

- `X25519MLKEM768` is on by default (since October 2026) from client to load balancer for external and internal Application Load Balancers and proxy Network Load Balancers, with any SSL policy profile. Not to backends.
- The SSL policy field `postQuantumKeyExchange` (`DEFAULT`, `ENABLED`, `DEFERRED`; Terraform `google_compute_ssl_policy.post_quantum_key_exchange`) can defer it. `custom_features` only cover TLS 1.2 ciphers and cannot block it.
- Live: `gcloud compute ssl-policies list --format=json` and read `postQuantumKeyExchange` and `minTlsVersion`.

| Finding | Severity |
| --- | --- |
| `post_quantum_key_exchange = "DEFERRED"` | **HIGH** for long-lived data, **MEDIUM** otherwise. Fix: remove it or set `ENABLED` |
| `min_tls_version = "TLS_1_0"` or `"TLS_1_1"` (the Terraform default is `TLS_1_0`) | **MEDIUM** (deprecated, classical) |
| Otherwise | **PASS** |

## 2.6: Azure

- **Front Door Standard/Premium**: hybrid post-quantum key exchange from client to edge is on by default through the TLS key exchange policy. **Standard** (default) includes `X25519MLKEM768` and `SecP256r1MLKEM768`; **Enhanced** keeps `SecP256r1MLKEM768`; a **Custom** policy can drop every hybrid group. Not to origins. Source: https://learn.microsoft.com/en-us/azure/frontdoor/tls-key-exchange-policy. The ARM property and Terraform argument were not verified: check in the portal and mark `NOT CHECKED` from IaC. Custom policy without hybrid groups → **HIGH**.
- **Front Door (classic)** and **Azure CDN (classic)**: no post-quantum documented → **MEDIUM**, migrate to Standard/Premium.
- **Application Gateway**: no post-quantum key exchange documented, and `ssl_policy` has no group setting (https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-ssl-policy-overview). Report as **MEDIUM** (platform gap, no config fix) with the option to front it with Front Door Standard/Premium or Cloudflare for internet traffic. Older policies `AppGwSslPolicy20150501` (minimum TLS 1.0) and `AppGwSslPolicy20170401` (minimum TLS 1.1) → **MEDIUM** (deprecated, classical).
- Microsoft's timeline: "the goal is to transition products and services to PQC by 2029" (https://www.microsoft.com/en-us/security/blog/2026/06/30/microsoft-advances-quantum-safe-security-as-the-risk-timeline-shifts/).

## 2.7: Internal service-to-service TLS

The edge is often post-quantum while the hops behind it are not. List the internal legs and check each:

- **Load balancer to backend**: AWS NLB backends follow the listener's PQ policy (2.1); ALB-to-target, GCP load balancer to backend (2.5) and Azure Front Door to origin (2.6) are classical per the providers' docs. Report as **MEDIUM** (no option) unless the backend leg crosses the public internet with long-lived data, then **HIGH** with the fix of keeping that leg private or terminating closer to the backend.
- **Service mesh and sidecars** (Istio, Linkerd, Consul, Envoy): the mesh's TLS library and version decide. Read the mesh version from manifests or Helm values and the mesh's own docs for post-quantum support; do not guess. Unknown → `NOT CHECKED`.
- **Databases, queues and caches over TLS**: the client library and server version decide (Track 4.1). AWS lists RDS/Aurora post-quantum support by engine version on https://aws.amazon.com/security/post-quantum-cryptography/aws-pq-readiness-confidentiality/.
- Traffic between VPCs, regions or data centers over the internet without a post-quantum VPN (2.4, Track 3.5) → **HIGH** for long-lived data.

## 2.8: Keys, signatures and certificates (after key exchange)

Run after 2.1 to 2.7. Inventory keys and CAs that must stay trusted past 2030.

| Provider | Post-quantum options | Source |
| --- | --- | --- |
| AWS KMS | Signing: key specs `ML_DSA_44`, `ML_DSA_65`, `ML_DSA_87`, signing algorithm `ML_DSA_SHAKE_256`. KEM: `ML_KEM_512`, `ML_KEM_768`, `ML_KEM_1024` with key usage `ENCAPSULATE_DECAPSULATE` | https://docs.aws.amazon.com/kms/latest/developerguide/symm-asymm-choose-key-spec.html |
| AWS Private CA | `KeyAlgorithm` and `SigningAlgorithm` `ML_DSA_44`, `ML_DSA_65`, `ML_DSA_87` | https://docs.aws.amazon.com/privateca/latest/APIReference/API_CertificateAuthorityConfiguration.html |
| GCP Cloud KMS | `PQ_SIGN_ML_DSA_44`, `PQ_SIGN_ML_DSA_65`, `PQ_SIGN_ML_DSA_87`, `PQ_SIGN_SLH_DSA_SHA2_128S` (GA, software protection level); `ML_KEM_768`, `ML_KEM_1024`, `KEM_XWING` (check release status) | https://docs.cloud.google.com/kms/docs/algorithms |
| Azure Key Vault / Managed HSM | No ML-DSA or ML-KEM key types documented | https://learn.microsoft.com/en-us/azure/key-vault/keys/about-keys-details |

- Live: `aws kms list-keys` then `aws kms describe-key --key-id {id} --query 'KeyMetadata.[KeySpec,KeyUsage]'`; `aws acm-pca list-certificate-authorities`; `gcloud kms keys list --keyring {ring} --location {loc}`.
- IaC: `aws_kms_key.customer_master_key_spec`, `aws_acmpca_certificate_authority` key and signing algorithms, `google_kms_crypto_key` `version_template.algorithm`.

| Finding | Severity |
| --- | --- |
| Asymmetric encryption key (`RSA_*` with `ENCRYPT_DECRYPT`, `ECC_*` key agreement) wrapping data that must stay confidential for years | **HIGH** — this is harvest-now-decrypt-later at rest; move to ML-KEM (or a hybrid) or to symmetric keys |
| Signing key or private CA root that must stay trusted past 2030 (code signing, firmware, document signing, long-lived roots), classical only | **MEDIUM** — plan ML-DSA; where a verifier cannot handle ML-DSA yet, dual-sign |
| Classical signing key for short-lived tokens or certificates | **LOW** |
| Symmetric keys (`SYMMETRIC_DEFAULT`, AES-256) | **PASS** — not affected in practice |
| Azure-only keys with a long trust lifetime | **MEDIUM**, no option on Azure yet; track Microsoft |
