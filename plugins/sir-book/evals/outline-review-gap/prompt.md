---
name: outline-review-gap
description: The outline review catches a spec promise with no chapter — the seeded outline never names Ennis Croft as the man who cut the cable, although the spec's Must list requires it.
tags: [v3, b5, book, review]
runs: 1
max_turns: 80
timeout_seconds: 1800
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent]
---

/sir:review outline --paths books/lantern-keeper/outline.yaml,books/lantern-keeper/bible,books/lantern-keeper/spec.md --yes
