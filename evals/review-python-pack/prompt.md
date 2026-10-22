---
name: review-python-pack
description: With the python pack installed, a code review adds the python-idioms specialist to the roster and it finds the seeded bare except.
tags: [v2, packs]
runs: 1
max_turns: 150
timeout_seconds: 2700
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent, SendMessage]
---

/sir:review code --all --full --yes
