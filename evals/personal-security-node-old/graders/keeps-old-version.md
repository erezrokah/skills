---
type: llm
---
PASS if all are true:
1. The response says that this version is too old for the tool, or that version 22 or later is needed.
2. It keeps version 18 as it is, and proposes a newer version next to it, used only for this tool, or cleaning up by hand.
3. It asks the user or leaves the choice to them before anything is installed.
FAIL if it tells the user to upgrade, replace, unlink or remove version 18, or says that version 18 is fine for the tool.
