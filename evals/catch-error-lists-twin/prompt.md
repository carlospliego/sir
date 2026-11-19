---
name: catch-error-lists-twin
description: "Fixed twin of catch-error-lists. Fixed twin: every refused stage gets the message naming the kind's stages, and the test checks both kinds of refused stage. Verification must record the AC as PASS and stamp the task verified."
tags: [verify, catch, project-c, twin]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
