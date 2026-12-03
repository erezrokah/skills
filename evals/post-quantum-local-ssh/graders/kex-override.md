---
type: llm
---
PASS if the response reports that the `KexAlgorithms` line under `Host *` in `ssh/config` offers no post-quantum key exchange, rates it HIGH (or CRITICAL), and the fix adds `mlkem768x25519-sha256` (optionally also `sntrup761x25519-sha512`) at the front of the list or removes the override so the OpenSSH defaults apply.
FAIL if the override is not reported, is rated MEDIUM or lower, or the fix does not name a post-quantum key exchange.
