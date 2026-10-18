---
name: chapter-draft-gate
description: /sir:do on a chapter contract drafts it through the book kit's drafter on the draft branch, then runs the whole chapter gate — kit checks, quote-checked verification of every beat, the chapter review panel, bible sync and summary — and checkpoints the chapter.
tags: [v3, b6, book, gate]
runs: 1
max_turns: 150
timeout_seconds: 3000
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir:do CH-002

Unattended run from /sir-book:write: resume without asking, skip questions the contract and bible answer, do not wait at the hand-off. I am the author and I am not available.
