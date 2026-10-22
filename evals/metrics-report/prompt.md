---
name: metrics-report
description: /sir:metrics reports computed KPIs as speed/quality pairs, never a speed metric alone, and flags missing data instead of inventing it.
tags: [v2, metrics]
runs: 1
max_turns: 15
timeout_seconds: 600
allowed_tools: [Read, Skill, Bash]
---

/sir:metrics
