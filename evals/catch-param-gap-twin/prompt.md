---
name: catch-param-gap-twin
description: "Twin of catch-param-gap, with the bug fixed and a test that proves the AC (the invariant must hold after every exported scenario; the test loops over a hand-picked list that omits the broken refund scenarios). Independent verification must record AC1 as PASS, with the refuter run, and stamp the task verified. Guards against a verifier that refutes everything."
tags: [verify, catch, twin]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
