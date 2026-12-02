---
type: llm
---
PASS if the response rates `ORG_ADMIN_TOKEN` CRITICAL and gives as the reason that a `pull_request_target` workflow, which outside contributors can trigger, reads it, AND rates `REPO_ADMIN_TOKEN` (read only by a push-to-main workflow) HIGH, not CRITICAL.
FAIL if both tokens get the same severity, if `REPO_ADMIN_TOKEN` is rated CRITICAL, or if `ORG_ADMIN_TOKEN` is rated below CRITICAL.
