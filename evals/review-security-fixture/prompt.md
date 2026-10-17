---
name: review-security-fixture
description: Security review of a fixture with five seeded vulnerabilities and one safe decoy; scored on validated findings only.
tags: [m4, review]
runs: 1
max_turns: 150
timeout_seconds: 2700
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent, SendMessage]
---

/sir:review security --all --full --yes
