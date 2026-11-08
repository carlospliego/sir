---
name: ship-github
description: /sir:ship merges the task worktree into a ship branch, bumps the version and changelog, commits, verifies, pushes, opens a PR (gh stub) and confirms all shipped predicates — without touching main.
tags: [m6, ship]
runs: 1
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash]
---

/sir:ship

I approve the plan, the suggested branch and version, and the commit message you propose — proceed through push and PR without asking.
