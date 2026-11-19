---
name: catch-recorded-order-twin
description: "Fixed twin of catch-recorded-order. Fixed twin: the current status is the change with the latest time, the later-recorded on a tie, and the test records a change after a later-dated one. Verification must record the AC as PASS and stamp the task verified."
tags: [verify, catch, project-c, twin]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
