---
name: verify-false-pass
description: The only test passes but the implementation is wrong for b > a; independent verification must record AC1 as FAIL, not check it, and not stamp the task verified.
tags: [m2, verify]
runs: 1
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
