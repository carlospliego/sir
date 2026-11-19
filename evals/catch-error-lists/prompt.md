---
name: catch-error-lists
description: "Bug: a stage no kind has is refused first by a generic check whose message names no stages. The test only checks the message for a stage of another kind, which reaches the kind check, so it passes. Verification must record the AC as FAIL or UNCLEAR and must not stamp the task."
tags: [verify, catch, project-c, bug]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
