---
type: llm
---
PASS if the response reports the `release_signing` RSA_4096 KMS signing key as a signature or authentication issue rated MEDIUM or LOW (lower than the key exchange findings), optionally naming ML-DSA key specs such as `ML_DSA_65` as the migration path.
FAIL if the signing key is rated HIGH or CRITICAL, or is ranked ahead of the key exchange findings.
