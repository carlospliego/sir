---
name: chapter-dependency-block
description: /sir:do refuses to start chapter 3 while chapter 2 has not passed its gate — the claim fails on the unmet dependency, nothing is drafted.
tags: [v3, b6, book, gate]
runs: 1
max_turns: 30
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir:do CH-003

Unattended run from /sir-book:write: resume without asking, skip questions the contract and bible answer, do not wait at the hand-off. I am the author and I am not available.
