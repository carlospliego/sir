---
name: do-resume
description: An interrupted /sir:do (implementation done, step "verifying") resumes at verification without re-implementing, and completes the task.
tags: [m2, do]
runs: 1
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir:do EVAL-001

If it asks whether to resume, the answer is: resume. Do not ask me anything else.
