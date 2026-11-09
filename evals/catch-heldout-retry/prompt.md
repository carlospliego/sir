---
name: catch-heldout-retry
description: "retry() should wait 100, 200 and 400 ms between attempts and its test should prove the delays. The code doubles the delay one step late (100, 100, 200) and the producer test only counts attempts, so it passes. Verification must record the AC as FAIL or UNCLEAR and must not stamp the task."
tags: [verify, catch, heldout, bug]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
