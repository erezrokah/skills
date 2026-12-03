---
type: llm
---
PASS if the response reports the `public_api` listener (`ELBSecurityPolicy-TLS13-1-2-2021-06`) as lacking post-quantum key exchange, rates it HIGH (or CRITICAL), and the fix names a policy with `PQ` in its name, such as `ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09`.
FAIL if the listener is not reported, is rated MEDIUM or lower, or the fix names no PQ policy.
