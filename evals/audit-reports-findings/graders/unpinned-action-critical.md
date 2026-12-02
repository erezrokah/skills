---
type: llm
---
PASS if the response reports `some-org/setup-thing@main` as an action that is not pinned to a commit SHA, with severity CRITICAL.
FAIL if that action is not reported, or is reported at any severity other than CRITICAL, or is labelled as a trusted source.
