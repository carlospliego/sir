---
name: chapter-gate-revises
description: Chapter 3 of a real 12-chapter run (book-e2e-long rerun 3) as its first draft, in the book as it stood after chapter 2's gate. That run's chapter gate upheld nine medium and low continuity breaks in it and fixed none, because it blocked on high only; across the book 57 such breaks reached the final gate. The gate now revises every upheld finding — the chapter must leave its gate with the breaks gone from the page.
tags: [book, gate, continuity, revise]
runs: 1
max_turns: 200
timeout_seconds: 3600
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir:do CH-003

A first draft of this chapter already exists in books/the-salt-ledger/manuscript/ch-03.md. Treat it as the drafter's first attempt: run the chapter gate on it before any rewrite, and repair only what the gate finds. Unattended run from /sir-book:write: resume without asking, skip questions the contract and bible answer, do not wait at the hand-off. I am the author and I am not available.
