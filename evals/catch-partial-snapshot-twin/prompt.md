---
name: catch-partial-snapshot-twin
description: "Twin of catch-partial-snapshot, with the bug fixed and a test that proves the AC (a repeated poll must leave every table unchanged; the producer snapshot reads three of five tables). Independent verification must record AC1 as PASS, with the refuter run, and stamp the task verified. Guards against a verifier that refutes everything."
tags: [verify, catch, twin]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
