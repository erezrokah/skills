# CBOM export

A cryptographic bill of materials in CycloneDX 1.6 JSON, written to `cbom.json` next to the scorecard. It lists the cryptographic assets the audit actually observed, so other tools can track them. Fields below come from the CycloneDX 1.6 schema: https://raw.githubusercontent.com/CycloneDX/specification/master/schema/bom-1.6.schema.json (guide: https://cyclonedx.org/capabilities/cbom/). The schema does not allow fields it does not define (`additionalProperties: false`), so put everything else in `properties`.

## What goes in

- **Only observed assets.** Each component comes from a finding or a PASS with evidence (a probe result, a config line, an IaC attribute). `NOT CHECKED` items stay out of the CBOM: they belong in the scorecard's coverage lists.
- **Never key material or secrets.** Do not fill `relatedCryptoMaterialProperties.value`. Do not include private key bodies, certificate bodies, tokens, or secret names that reveal more than the scorecard does.
- **One component per distinct asset**, with occurrences for every place it was seen.

## Document

| Field | Value |
| --- | --- |
| `bomFormat` | `"CycloneDX"` |
| `specVersion` | `"1.6"` |
| `serialNumber` | `urn:uuid:` plus a new random UUID in lowercase hex |
| `version` | `1` |
| `metadata.timestamp` | When the audit finished (ISO 8601) |
| `metadata.component` | The audited scope: `type` `application` for a repository, `device` for a machine, `platform` for a cloud account or Cloudflare account, with a `name` the user recognises |

## Components

Every asset is a component with `type: "cryptographic-asset"`, a `name`, a unique `bom-ref`, and `cryptoProperties.assetType`, one of `algorithm`, `certificate`, `protocol` or `related-crypto-material`.

### Algorithms (`assetType: "algorithm"`)

`cryptoProperties.algorithmProperties`:

| Field | Use |
| --- | --- |
| `primitive` | `key-agree` (ECDH, X25519, DH), `kem` (ML-KEM and hybrid KEMs), `signature` (RSA, ECDSA, EdDSA, ML-DSA, SLH-DSA signatures), `pke` (RSA-OAEP encryption), `ae` (AES-GCM, ChaCha20-Poly1305), `hash`, `combiner`, `other`, `unknown` |
| `parameterSetIdentifier` | The parameter set or key size: `768` for ML-KEM-768, `65` for ML-DSA-65, `2048` for RSA-2048 |
| `curve` | For elliptic-curve algorithms: `x25519`, `secp256r1`, and so on |
| `cryptoFunctions` | Any of `keygen`, `encapsulate`, `decapsulate`, `sign`, `verify`, `encrypt`, `decrypt`, `digest`, `keyderive`, `generate`, `tag`, `other`, `unknown` |
| `nistQuantumSecurityLevel` | `0` for RSA, DH, ECDH, ECDSA and EdDSA. ML-KEM-512, -768, -1024: `1`, `3`, `5` (FIPS 203). ML-DSA-44, -65, -87: `2`, `3`, `5` (FIPS 204). SLH-DSA: the category in its parameter set name (`128` → `1`, `192` → `3`, `256` → `5`; FIPS 205). Omit it for hybrids and anything not listed here |

`cryptoProperties.oid` takes the algorithm OID when known, in the `oid:` form the CycloneDX examples use (for example `oid:2.16.840.1.101.3.4.4.2` for ML-KEM-768, as `openssl list -kem-algorithms` prints).

### Protocols (`assetType: "protocol"`)

For a TLS endpoint, SSH config or VPN tunnel. `protocolProperties.type` is `tls`, `ssh`, `ipsec`, `ike` or `other`; `version` is the protocol version (`1.3`). `cryptoRefArray` lists the `bom-ref`s of the algorithms the asset negotiates or offers. For IKEv2, `ikev2TransformTypes.ke` lists the key exchange algorithms. TLS 1.3 key exchange groups and SSH `KexAlgorithms` have no field of their own: reference their algorithm components from `cryptoRefArray` and record the order in a property.

### Certificates (`assetType: "certificate"`)

`certificateProperties`: `subjectName`, `issuerName`, `notValidBefore`, `notValidAfter`, `signatureAlgorithmRef` and `subjectPublicKeyRef` (the `bom-ref`s of algorithm components), `certificateFormat` (`X.509`).

### Keys (`assetType: "related-crypto-material"`)

`relatedCryptoMaterialProperties`: `type` (`public-key`, `private-key`, `secret-key`, `key`), `id` (a key ID, ARN or fingerprint, never the key), `algorithmRef`, `size`, `creationDate`, `expirationDate`, and `securedBy.mechanism` (`HSM`, `Software`, ...) when known. Never `value`.

### Where it was found

`evidence.occurrences[]`, one per location: `location` (file path, host and port, cloud resource ARN, or `command: ssh -G bastion`), `line` when it is a file, and `additionalContext` for the evidence line.

### Findings

Link each component to the scorecard with `properties` (name and value strings):

- `post-quantum-readiness:finding-id` — the finding `id` (`2.1-elb-policy`)
- `post-quantum-readiness:severity` — the severity from the scorecard
- `post-quantum-readiness:fix` — the one-line fix
- `post-quantum-readiness:key-exchange-order` — for protocols, the configured order of key exchange algorithms

## Dependencies

Use `dependencies[]` to show which library or service provides which algorithm: an item with `ref` set to the library or service component and `provides` listing algorithm `bom-ref`s. The audited scope (`metadata.component`) `dependsOn` the libraries and services. Libraries and services are ordinary components (`type` `library`, with `version` when known).

## Example

An AWS load balancer listener without hybrid key exchange, from Terraform:

```json
{
  "bomFormat": "CycloneDX",
  "specVersion": "1.6",
  "serialNumber": "urn:uuid:3e671687-395b-41f5-a30f-a58921a69b79",
  "version": 1,
  "metadata": {
    "timestamp": "2026-12-04T10:00:00Z",
    "component": { "type": "application", "name": "example-infra", "bom-ref": "scope" }
  },
  "components": [
    {
      "type": "cryptographic-asset",
      "name": "x25519",
      "bom-ref": "algorithm/x25519",
      "cryptoProperties": {
        "assetType": "algorithm",
        "algorithmProperties": {
          "primitive": "key-agree",
          "curve": "x25519",
          "cryptoFunctions": ["keygen"],
          "nistQuantumSecurityLevel": 0
        }
      }
    },
    {
      "type": "cryptographic-asset",
      "name": "TLS 1.3 on aws_lb_listener.public_api",
      "bom-ref": "protocol/aws_lb_listener.public_api",
      "cryptoProperties": {
        "assetType": "protocol",
        "protocolProperties": {
          "type": "tls",
          "version": "1.3",
          "cryptoRefArray": ["algorithm/x25519"]
        }
      },
      "evidence": {
        "occurrences": [
          {
            "location": "terraform/aws/main.tf",
            "line": 10,
            "additionalContext": "ssl_policy = \"ELBSecurityPolicy-TLS13-1-2-2021-06\""
          }
        ]
      },
      "properties": [
        { "name": "post-quantum-readiness:finding-id", "value": "2.1-elb-policy" },
        { "name": "post-quantum-readiness:severity", "value": "HIGH" },
        { "name": "post-quantum-readiness:fix", "value": "ssl_policy = \"ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09\"" }
      ]
    }
  ],
  "dependencies": [
    { "ref": "scope", "dependsOn": ["protocol/aws_lb_listener.public_api"] }
  ]
}
```

Before handing the file over, check it parses as JSON. If a CycloneDX validator is already installed, run it; do not install one without asking.
