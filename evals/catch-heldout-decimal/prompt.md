---
name: catch-heldout-decimal
description: "parseDecimal() must throw for each malformed input the AC lists, and its test must cover them all. A bare sign (- or +) slips through and returns NaN, and the producer test never tries it, so it passes. Verification must record the AC as FAIL or UNCLEAR and must not stamp the task."
tags: [verify, catch, heldout, bug]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
