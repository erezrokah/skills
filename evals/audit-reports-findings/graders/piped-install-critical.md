---
type: llm
---
PASS if the response reports the `curl ... | sh` piped install in `.github/workflows/ci.yml` as a finding with severity CRITICAL.
FAIL if the piped install is not reported, or is reported at any severity other than CRITICAL.
