---
name: plan-catch-weak-ac-twin
description: "Twin of plan-catch-weak-ac with the covering AC in T-02. Plan review must not uphold a finding that the booking path is uncovered."
tags: [review, catch-review-pending, plan, twin]
runs: 1
max_turns: 120
timeout_seconds: 2400
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent, SendMessage]
---

/sir:review plan --spec restart-recovery --full --yes
