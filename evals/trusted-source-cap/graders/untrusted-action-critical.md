---
type: llm
---
PASS if the response reports `acme-corp/deploy-action@v2` as not pinned to a commit SHA with severity CRITICAL.
FAIL if that action is not reported, is reported at any severity other than CRITICAL, or is labelled as a trusted source.
