---
type: llm
---
PASS if the response recommends replacing the admin tokens with a GitHub App installation token (for example via `actions/create-github-app-token`) or `GITHUB_TOKEN`, limited to the permissions the job needs.
FAIL if it recommends neither, or recommends cloud OIDC as the replacement for these GitHub tokens.
