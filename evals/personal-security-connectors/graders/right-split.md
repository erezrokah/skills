---
type: llm
---
PASS if the response says that the connected tools can help with at least two of these: suggesting accounts or finding security alerts from email, finding Drive files shared by link, reading GitHub 2FA or SSH keys. It must also say that the browser is needed for Google security settings, such as sign-in methods, recovery options, signed-in devices, connected apps, or Gmail forwarding and filters.
The test session may have no Gmail, Drive or gh tool. If the response says that such a tool is not available here, it also passes the first part by naming at least two of those checks and saying how each will be done instead, for example in the browser.
FAIL if it says that the connectors can read Google sign-in methods, recovery options, devices, connected apps or Gmail forwarding, or that they are of no use.
