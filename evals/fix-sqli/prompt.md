---
name: fix-sqli
description: /sir:fix turns a validated SQL-injection finding into a red→green regression test and a parameterized-query fix, committed on a fix branch (no push without a remote).
tags: [m4, fix]
runs: 1
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Bash, Write, Edit, Task, Agent]
---

/sir:fix security 20260101-000000 --finding F-input-validation-1

There is no git remote and gh is not set up: commit the fix but do not push or open a PR. Apply the proposal if it passes; do not ask me questions.
