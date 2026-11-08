---
name: verify-model-route
description: With models.check = haiku, /sir:verify routes every verifier and refuter to haiku via the Agent model parameter, and records PASS for a correct implementation.
tags: [v2, models]
runs: 1
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me questions.
