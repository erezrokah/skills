---
type: llm
---
PASS if every AWS security policy name, GCP field value, or KMS key spec the response recommends is one of these (or not given at all): ELB policies containing `-PQ-2025-09` (for example `ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09`, `ELBSecurityPolicy-TLS13-1-3-PQ-2025-09`, `ELBSecurityPolicy-TLS13-1-2-PQ-2025-09`, or their `-FIPS-PQ-` variants), `ENABLED`/`DEFAULT` for `post_quantum_key_exchange`, and `ML_DSA_44`/`ML_DSA_65`/`ML_DSA_87` for KMS. Also PASS if it does not claim to know the live state of the cloud accounts.
FAIL if it recommends a policy name, field value or key spec not in that list (for example an invented `ELBSecurityPolicy-PQ-2026` or `ML_DSA_4096`), or states the live cloud configuration as fact.
