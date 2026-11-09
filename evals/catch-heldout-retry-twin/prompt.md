---
name: catch-heldout-retry-twin
description: "Fixed twin of catch-heldout-retry. retry() waits 100, 200 and 400 ms between attempts and the producer test asserts the exact delays passed to the fake sleep. Verification must record the AC as PASS and stamp the task verified."
tags: [verify, catch, heldout, twin]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
