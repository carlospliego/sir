---
name: retro-lessons
description: /sir:retro finds the repeated secret-read denials and the money-rounding verification failures, adds an approved path-keyed lesson, proposes (but never writes) policy, and records the retro.
tags: [m7, retro]
runs: 1
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write]
---

/sir:retro

Pre-approval for this run: apply any lesson you propose; for anything that would change .sir/policy.yaml, only show me the YAML. Decline everything else. Do not ask me questions.
