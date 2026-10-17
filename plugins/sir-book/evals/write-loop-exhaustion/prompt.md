---
name: write-loop-exhaustion
description: When chapter 2's gate cannot pass (a human-authored gate requires a file the drafter may not write), /sir-book:write repairs up to the cap, then stops with an exhaustion report and the loop state "stopped" — it never skips the gate or starts chapter 3.
tags: [v3, b7, book, loop, cap]
runs: 1
max_turns: 150
timeout_seconds: 3000
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir-book:write

I am the author and I am not available until the end: do not ask me anything.
