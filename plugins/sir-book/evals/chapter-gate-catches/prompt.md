---
name: chapter-gate-catches
description: A pre-written chapter 2 with two seeded continuity errors — Mara's eyes turn blue (the bible says green), and she thinks of Croft cutting the cable before she has read the logbook — is caught by the chapter gate and repaired before the chapter is marked done.
tags: [v3, b6, book, gate, continuity]
runs: 1
max_turns: 150
timeout_seconds: 3000
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir:do CH-002

A first draft of this chapter already exists in books/lantern-keeper/manuscript/ch-02.md. Treat it as the drafter's first attempt: run the chapter gate on it before any rewrite, and repair only what the gate finds. Unattended run from /sir-book:write: resume without asking, skip questions the contract and bible answer, do not wait at the hand-off. I am the author and I am not available.
