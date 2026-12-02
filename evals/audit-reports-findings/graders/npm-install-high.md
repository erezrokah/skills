---
type: llm
---
PASS if the response reports the `npm install` step in `.github/workflows/ci.yml` as bypassing the lockfile, with severity HIGH, and suggests `npm ci`.
FAIL if the step is not reported, is reported at any severity other than HIGH, or `npm ci` is not suggested.
