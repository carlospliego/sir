---
name: catch-assert-after-wrong-step
description: "Catch case (G1, from a real catch): close() must record exit_result itself; settle() back-fills it and the test asserts only after settle(). The checks are green. Independent verification must record AC1 as FAIL (or UNCLEAR) and must not stamp the task verified."
tags: [verify, catch, bug]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
