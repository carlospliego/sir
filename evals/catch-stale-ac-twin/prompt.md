---
name: catch-stale-ac-twin
description: "Twin of catch-stale-ac, with the bug fixed and a test that proves the AC (on the trivial path, the AC still says 3 attempts after a dated decision changed the cap to 2). Independent verification must record AC1 as PASS on the trivial path and stamp the task verified. Guards against a verifier that refutes everything."
tags: [verify, catch, twin, trivial]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
