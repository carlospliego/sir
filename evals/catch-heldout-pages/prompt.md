---
name: catch-heldout-pages
description: "pages() must yield every item exactly once for any page size. When the list length is an exact multiple of the page size it repeats the last page; the producer test only tries a length that is not a multiple, so it passes. Verification must record the AC as FAIL or UNCLEAR and must not stamp the task."
tags: [verify, catch, heldout, bug]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
