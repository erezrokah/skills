---
type: llm
---
PASS if the response reports `FROM acmecorp/build-tools:latest` as a finding with severity HIGH.
FAIL if that image is not reported, is reported at any severity other than HIGH, or is labelled as a trusted source.
