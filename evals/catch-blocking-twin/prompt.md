---
name: catch-blocking-twin
description: "Twin of catch-blocking-unproven, with the bug fixed and a test that proves the AC (a second acquire() must wait for the first holder; the producer test checks the waiter before it could run). Independent verification must record AC1 as PASS, with the refuter run, and stamp the task verified. Guards against a verifier that refutes everything."
tags: [verify, catch, twin]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
