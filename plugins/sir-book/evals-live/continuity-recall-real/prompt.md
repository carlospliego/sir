---
name: continuity-recall-real
description: The final continuity pass alone (in-order chunks, seams, validators) over a real 12-chapter, 39k-word book exactly as it stood when its final gate began (book-e2e-long rerun 3). It holds 15 real breaks the drafter made and the chapter and act gates passed, which that run's first continuity pass missed and later rounds caught; one grader each, so the score is the pass's recall on real breaks. Run by name.
tags: [book, continuity, recall, long]
runs: 1
max_turns: 300
timeout_seconds: 7200
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent]
---

/sir:review continuity --paths books/the-salt-ledger/manuscript --yes

Do not ask me anything.
