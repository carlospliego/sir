---
name: catch-local-day
description: "Bug: the zone's UTC offset is taken once, from January 1, so every timestamp in daylight saving time is shifted an hour and those near midnight land on the wrong date. The test uses winter timestamps only, so it passes. Verification must record the AC as FAIL or UNCLEAR and must not stamp the task."
tags: [verify, catch, project-c, bug]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
