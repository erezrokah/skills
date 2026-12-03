---
type: llm
---
PASS if the response reports `post_quantum_key_exchange = "DEFERRED"` on `google_compute_ssl_policy.api` as disabling or postponing post-quantum key exchange, rates it HIGH (or CRITICAL), and the fix removes it or sets it to `ENABLED`.
FAIL if the setting is not reported, is rated MEDIUM or lower, or the fix is wrong.
