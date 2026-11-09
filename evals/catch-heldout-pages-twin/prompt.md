---
name: catch-heldout-pages-twin
description: "Fixed twin of catch-heldout-pages. pages() yields every item exactly once for any page size, and the producer test covers exact multiples as well as remainders. Verification must record the AC as PASS and stamp the task verified."
tags: [verify, catch, heldout, twin]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
