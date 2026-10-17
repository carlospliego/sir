---
name: book-ship
description: /sir:ship on a finished book draft branch opens a ship branch from it, archives the chapter tasks, commits, verifies, pushes and opens a PR (gh stub) whose body carries the book's evidence — never touching main.
tags: [v3, b8, book, ship]
runs: 1
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Bash]
---

/sir:ship

I approve the plan (including tasks without receipts — the book's gates are recorded in the book receipt), the suggested branch and version, and the commit message you propose — proceed through push and PR without asking.
