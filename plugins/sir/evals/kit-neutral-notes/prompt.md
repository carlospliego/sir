---
name: kit-neutral-notes
description: The core runs a non-software kit from data alone — /sir:do on a handbook page works on the kit's branch, runs only the kit's check, verifies every AC with verbatim quotes (quote-checked), checkpoints the passed gate, writes a receipt, and marks the task done.
tags: [v3, b1, b2, kit, quote]
runs: 1
max_turns: 80
timeout_seconds: 1500
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir:do DOC-001

The contract is final. Do not ask me any questions; use your best judgment and proceed through verification.
