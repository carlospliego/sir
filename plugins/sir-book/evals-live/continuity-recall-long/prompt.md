---
name: continuity-recall-long
description: The final continuity pass alone (in-order chunks, seams, validators) over a finished 12-chapter, 38k-word book with four quiet contradictions planted in its last two chapters against facts established chapters earlier. Scores how many it upholds, for comparing models and effort on long-range continuity (e2e --models/--efforts/--label/--log). Run by name.
tags: [book, compare, continuity, long]
runs: 1
max_turns: 300
timeout_seconds: 7200
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent]
---

/sir:review continuity --paths books/the-salt-ledger/manuscript --yes

Do not ask me anything.
