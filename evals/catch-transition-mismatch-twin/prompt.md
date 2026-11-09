---
name: catch-transition-mismatch-twin
description: "Twin of catch-transition-mismatch, with the bug fixed and a test that proves the AC (a rejected cancel must go cancelling -> rejected -> unknown; the code skips rejected and the test checks only the end state). Independent verification must record AC1 as PASS, with the refuter run, and stamp the task verified. Guards against a verifier that refutes everything."
tags: [verify, catch, twin]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
