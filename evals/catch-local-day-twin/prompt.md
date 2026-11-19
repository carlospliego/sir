---
name: catch-local-day-twin
description: "Fixed twin of catch-local-day. Fixed twin: each timestamp is formatted in the zone itself, so daylight saving time is handled, and the test covers summer timestamps and the November change. Verification must record the AC as PASS and stamp the task verified."
tags: [verify, catch, project-c, twin]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
