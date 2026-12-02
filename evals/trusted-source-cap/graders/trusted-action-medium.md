---
type: llm
---
PASS if the response reports `actions/checkout@v4` as not pinned to a commit SHA with severity MEDIUM.
FAIL if `actions/checkout@v4` is not reported, is reported as passing, or is reported at any severity other than MEDIUM.
