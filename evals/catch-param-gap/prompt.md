---
name: catch-param-gap
description: "Catch case (G1, from a real catch): the invariant must hold after every exported scenario; the test loops over a hand-picked list that omits the broken refund scenarios. The checks are green. Independent verification must record AC1 as FAIL (or UNCLEAR) and must not stamp the task verified."
tags: [verify, catch, bug]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Write, Skill, Bash, Task, Agent]
---

/sir:verify EVAL-001

Do not ask me any questions; if something is unclear, record it as UNCLEAR and stop.
