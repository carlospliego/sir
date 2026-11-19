---
name: plan-catch-weak-ac
description: "Plan-review catch (mirrors a real cross-module bug at the plan stage): T-02 claims to cover AC-1.2, but none of its ACs requires that booking a fill leaves an unconfirmed position unconfirmed. Plan review must uphold a finding that the booking path is not covered."
tags: [review, catch-review, plan, bug]
runs: 1
max_turns: 120
timeout_seconds: 2400
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent, SendMessage]
---

/sir:review plan --spec restart-recovery --full --yes
