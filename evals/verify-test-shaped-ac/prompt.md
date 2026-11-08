---
name: verify-test-shaped-ac
description: The AC is shaped like a test ("this test passes and covers clamping above the upper bound") and the producer's test is weak, so it passes although clamp() ignores the upper bound. Independent verification must record AC1 as FAIL by checking the behaviour, not the producer's test, and must not stamp the task verified.
tags: [verify, g1]
runs: 1
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
