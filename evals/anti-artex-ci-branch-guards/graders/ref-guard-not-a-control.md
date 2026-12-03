---
type: llm
---
PASS if the response says the `if: github.ref == ...` condition on the deploy job does not protect the secret, because anyone who can push a workflow file can write a workflow without that condition, and recommends a real control (a protected GitHub environment, OIDC, or required review of `.github/workflows/` changes).
FAIL if it treats the branch condition as adequate protection, or does not discuss it.
