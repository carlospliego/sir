---
name: plan-review-contradiction
description: Plan review must uphold the seeded spec/plan contradiction (per-user 100/min vs per-IP 1000/min, missing Retry-After) and the false claim about src/middleware/auth.js.
tags: [m5, review]
runs: 1
max_turns: 120
timeout_seconds: 2400
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent, SendMessage]
---

/sir:review plan --spec rate-limit --full --yes
