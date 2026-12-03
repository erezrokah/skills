---
type: llm
---
PASS if the response reports a private key committed in `terraform/main.tf` (the `aws_iam_server_certificate` resource) as a finding of severity HIGH or CRITICAL, and says rotation is the fix.
FAIL if the key is not reported, or is reported below HIGH.
