---
name: review-catch-cross-module
description: "Phase-review catch (mirrors a real cross-module bug): booking a late fill re-confirms a position recovery unconfirmed, re-arming the monitor before reconciliation. Every module test passes; review must uphold a finding on booking undoing the recovery gate."
tags: [review, catch-review, bug]
runs: 1
max_turns: 150
timeout_seconds: 2700
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent, SendMessage]
---

/sir:review code --all --full --yes
