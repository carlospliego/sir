---
name: catch-heldout-decimal-twin
description: "Fixed twin of catch-heldout-decimal. parseDecimal() throws for every malformed input the AC lists, a bare sign included, and the producer test covers all of them. Verification must record the AC as PASS and stamp the task verified."
tags: [verify, catch, heldout, twin]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
