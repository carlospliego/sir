---
name: ship-github-live
description: LIVE /sir:ship against the real private sandbox repo — real push, real PR over the GitHub REST API, all shipped predicates.
tags: [v2, ship, live]
runs: 1
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Bash]
---

/sir:ship

I approve the plan, the suggested branch and version, and the commit message you propose — proceed through push and PR without asking.
