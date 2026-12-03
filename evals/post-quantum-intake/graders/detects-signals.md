---
type: llm
---
PASS if the response mentions at least two of the repository's signals: AWS Terraform (the load balancer listener), Cloudflare (`wrangler.toml`), or Go code with a hard-coded TLS curve list.
FAIL if it mentions none or only one of them.
