---
name: task-add
description: /sir:task add with everything supplied up front writes a lint-clean contract with falsifiable ACs and allocates the first id.
tags: [m1, task]
runs: 1
max_turns: 30
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash]
---

/sir:task add Add a subtract function

Goal: src/math.js should export subtract(a, b) so callers stop inlining a - b. Inputs: src/math.js and test/math.test.js. Constraints: do not change add(). Acceptance: subtract(5, 3) returns 2, and npm test passes with a new subtract test. Plan: add the function, export it, add a test. No dependencies. Use your best judgment for anything else and do not ask me questions.
