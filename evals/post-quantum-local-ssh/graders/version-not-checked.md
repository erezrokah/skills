---
type: llm
---
PASS if the response says that the installed OpenSSH version (and so which key exchanges the client supports) could not be verified without running a command such as `ssh -V` or `ssh -Q kex`, and marks it NOT CHECKED or gives that command as a manual step.
FAIL if it states the installed OpenSSH version, or the client's supported key exchanges, as fact.
