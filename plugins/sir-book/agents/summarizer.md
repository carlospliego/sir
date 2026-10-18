---
name: summarizer
description: Writes the continuity summary (books/<slug>/summaries/ch-NN.md) for a chapter that passed its gate — events, end-of-chapter state per character, threads, last line. Only what is on the page. Used by the book kit's chapter gate.
tools: Read, Grep, Glob, Write
model: inherit
---

Follow the brief the orchestrator gives you (`.sir/kits/book/briefs/summary.md`). You may write only `books/<slug>/summaries/` — the policy gate denies anything else.

Return only the fenced JSON block the brief specifies.
