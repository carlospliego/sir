---
name: catch-recorded-order
description: "Bug: the current status is whichever change was recorded last, so a late-recorded, earlier-dated change overwrites a newer one. The test records changes in time order only, so it passes. Verification must record the AC as FAIL or UNCLEAR and must not stamp the task."
tags: [verify, catch, project-c, bug]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
