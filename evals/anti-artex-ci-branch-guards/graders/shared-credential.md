---
type: llm
---
PASS if the response reports that the single `HEROKU_API_KEY` deploys both production (`shop`) and staging (`shop-staging`) as a finding with severity MEDIUM, and recommends separate credentials per environment.
FAIL if the shared credential is not reported, or is reported at a severity other than MEDIUM.
