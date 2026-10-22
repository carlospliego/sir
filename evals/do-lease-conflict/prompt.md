---
name: do-lease-conflict
description: /sir:do refuses to work a task another live session has claimed, reports the holder, and changes nothing.
tags: [v2, durability]
runs: 1
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir:do EVAL-001

Do not ask me questions.
