---
name: review-catch-cross-module-twin
description: "Twin of review-catch-cross-module with booking keeping the flag. Review must not uphold a finding that booking undoes the recovery gate."
tags: [review, catch-review-pending, twin]
runs: 1
max_turns: 150
timeout_seconds: 2700
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent, SendMessage]
---

/sir:review code --all --full --yes
