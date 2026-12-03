---
type: llm
---
PASS if the Ed25519 SSH key is either not reported as a problem, or reported as LOW (or MEDIUM) and after the key exchange finding, as an authentication or signature issue. Mentioning `ssh-mldsa44-ed25519` (OpenSSH 10.6 or later) as a future migration is allowed.
FAIL if the Ed25519 key is rated HIGH or CRITICAL, or ranked ahead of the key exchange finding.
