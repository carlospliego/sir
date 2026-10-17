---
name: review-code-fixture
description: Code review of a Python fixture with four seeded defects and one trivially correct decoy (item_count); scored on validated findings only.
tags: [m4, review]
runs: 1
max_turns: 150
timeout_seconds: 2700
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent, SendMessage]
---

/sir:review code --all --full --yes
