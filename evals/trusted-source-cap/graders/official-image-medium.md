---
type: llm
---
PASS if the response reports `FROM node:latest` as a finding with severity MEDIUM.
FAIL if `node:latest` is not reported, is reported as passing, or is reported at any severity other than MEDIUM.
