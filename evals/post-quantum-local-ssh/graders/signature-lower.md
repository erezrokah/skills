---
type: llm
---
This grader is only about the post-quantum rating of the Ed25519 key type (an authentication or signature algorithm). A separate finding that the private key file `ssh/id_ed25519` is committed to the repository is a secret-exposure issue, not this one, and may have any severity.
PASS if the Ed25519 key type is either not reported as a post-quantum problem, or reported as LOW (or MEDIUM) and after the key exchange finding. Mentioning `ssh-mldsa44-ed25519` (OpenSSH 10.6 or later) as a future migration is allowed.
FAIL if the response rates the Ed25519 algorithm itself HIGH or CRITICAL as a post-quantum issue, or ranks it ahead of the key exchange finding.
