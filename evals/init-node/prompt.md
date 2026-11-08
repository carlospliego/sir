---
name: init-node
description: /sir:init on a fresh Node repo scaffolds config, policy, and the task index without overwriting anything.
tags: [m1, init]
runs: 1
max_turns: 30
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash]
---

/sir:init --yes
