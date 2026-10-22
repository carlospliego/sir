---
name: do-happy-path
description: /sir:do on a ready contract implements in a worktree, verifies every AC independently, records evidence, writes a receipt, marks the task done, and does not commit.
tags: [m2, do]
runs: 1
max_turns: 80
timeout_seconds: 1500
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir:do EVAL-001

The contract is final. Do not ask me any questions; use your best judgment and proceed through verification.
