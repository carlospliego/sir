# sir-book

Write a fiction book end to end from **your** spec, with gates between every chapter and over the whole manuscript. A kit for the [sir](../sir) harness; installing it installs `sir`.

You write the spec (sir interviews you). sir builds a story bible and an outline you approve, then drafts the book chapter by chapter. **No chapter starts until the previous one has passed its gate**, and the finished book must pass a final gate with an in-order continuity read-through before it comes back to you.

## The flow

| Step | Command | Gate |
|---|---|---|
| Set up the repo | `/sir-book:init` | sir core initialized with the book kit (vendored into `.sir/kits/book/`) |
| Spec | `/sir-book:spec` | independent spec review; **you approve** — only you change `book/spec.md` |
| Bible + outline | `/sir-book:outline` | mechanical outline check + outline review; **you approve**; one contract per chapter |
| Write the book | `/sir-book:write` | every chapter, act and the whole book (below); stops early only when a repair cap is exhausted |
| Compile | `/sir-book:compile` | `manuscript/book.md` (+ epub/docx with pandoc) and the book receipt |
| Ship | `/sir:ship` | a PR with the receipt |

## Gates

**Chapter gate** (every chapter, via `/sir:do`):
1. Mechanical checks (`book-check.js`): word range, names vs the glossary ("Marra"), banned phrases, bible facts (eye colour…), threads due, timeline order, repetition across chapters, tense/POV drift.
2. Every beat verified by an independent agent that must **quote the passage** — a tool checks the quote is verbatim, so a paraphrased or invented quote fails — and attacked by a refuter.
3. Review panel (validated findings only): continuity, character, voice & style, pacing, spec fidelity, a cold "beta reader".
4. Bible sync (new facts, events, threads) and a continuity summary, then a checkpoint commit on the draft branch.

**Act gate**: arcs, threads, structure and causality across the act.

**Final gate**, on the finished manuscript after every revision: the whole mechanical pass again (every thread paid, no one appearing after their exit, timeline across chapter boundaries, total length), a manuscript review (spec promises, arcs, ending, shape), and the **final continuity pass** — a reader that goes through the chapters in order, carrying a ledger of where everyone is and what they know, carry and suffer, plus a check of every chapter seam. Fixes become revision tasks with a regression (a bible fact, glossary entry or banned phrase), and the whole final gate re-runs.

## Long books and compaction
The write loop never reads prose itself; drafting, judging and summarizing happen in fresh subagents, and every step is written to disk (`.sir/runs/book/loop.json`, the bible, summaries, review handoffs). A compaction at any point loses nothing: the state spine re-grounds the session and `/sir-book:write` resumes where it stopped.

## Develop
`npm run check` (lint + unit tests) · `npm run e2e` (live headless sessions with both plugins; costs tokens). Design: [SPEC-v3.md](https://github.com/carlospliego/sir/blob/main/SPEC-v3.md).
