# sir-book

Write fiction books end to end from **your** specs, with gates between every chapter, over the whole manuscript, and a reader panel before the book comes back to you. A kit for the [sir](../sir) harness; installing it installs `sir`.

```
/plugin install sir-book --marketplace carlospliego/sir
```

**One repo per author.** You install sir-book in your own repo, describe yourself once (voice, themes, lines you won't cross, your readers), then start as many books as you like. Each book lives in `books/<slug>/`. Books can stand alone or form a series that shares a bible.

## The flow

| Step | Command | Gate |
|---|---|---|
| You, once | `/sir-book:init-author` | a structured interview → `author/` (who you are, your style and banned phrases, audience personas, the reader panel and each reviewer's model); **you approve**. Sets up the sir core too. |
| A new book | `/sir-book:init-book "<title>"` | a structured interview (genre and comps, premise, readers, must / never / ending, series) → the book's spec; independent spec review, including that the plot is something Claude can write; **you approve** |
| Bible + outline | `/sir-book:outline` | mechanical outline check + outline review; **you approve**; one contract per chapter |
| Write the book | `/sir-book:write` | every chapter, act and the whole book, then the reader panel (below); stops early only when a repair cap is exhausted |
| Compile | `/sir-book:compile` | `books/<slug>/manuscript/book.md` (+ epub/docx with pandoc) and the book receipt |
| Ship | `/sir:ship` | a PR per book (each is written on `book/<slug>`) with the receipt |

`/sir-book:spec` revises an existing book's spec. With several books, commands take `--book <slug>`, or use the active one.

## Your repo
```
author/       author.md, style.md, personas/, panel.yaml — yours; agents may read but never edit
series/<s>/   optional: a series' shared bible (characters, world, timeline, glossary)
books/<b>/    spec.md (yours), outline.yaml, bible/, manuscript/, summaries/, feedback/
work/         chapter contracts, numbered across all books
```

## Gates

**Chapter gate** (every chapter, via `/sir:do`):
1. Mechanical checks (`book-check.js`): word range, names vs the glossary ("Marra"), banned phrases (yours and the book's), bible facts (eye colour…), threads due, timeline order, repetition across chapters, tense/POV drift.
2. Every beat verified by an independent agent that must **quote the passage** — a tool checks the quote is verbatim, so a paraphrased or invented quote fails — and attacked by a refuter.
3. Review panel (validated findings only): continuity, character, voice & style, pacing, spec fidelity, a cold "beta reader".
4. Bible sync (new facts, events, threads — into the series bible when they recur) and a continuity summary, then a checkpoint commit.

**Act gate**: arcs, threads, structure and causality across the act.

**Final gate**, on the finished manuscript after every revision: the whole mechanical pass again (every thread paid, no one appearing after their exit, timeline across chapter boundaries and across the series, total length), a manuscript review (spec promises, arcs, ending, shape), and the **final continuity pass** — a reader that goes through the chapters in order, carrying a ledger of where everyone is and what they know, carry and suffer (starting from the previous book's ledger in a series), plus a check of every chapter seam.

**Reader panel**, once the final gate is clean. Each reviewer reads the whole book in order, in chunks, on its own model, and returns notes that quote the passage, say what the reader experiences and propose a concrete fix:

| Reviewer | Model | Reads for |
|---|---|---|
| Developmental editor | opus | structure, arcs, stakes, pacing, the spec's promises |
| Line editor | sonnet | prose and voice against your style |
| Copy editor | haiku | typos, grammar, punctuation, consistency |
| Genre specialist | opus | the genre's conventions and the comps' expectations |
| Sensitivity & authenticity reader | opus | representation, cultural and professional accuracy |
| Acquisitions editor | sonnet | the hook, the opening, market fit, a pitch |
| One target reader per persona | sonnet | where they'd be bored, confused or put it down; what they loved |

Change the roster or any model in `author/panel.yaml`, or add your own reviewers (a brief in `author/panel/<id>.md`). Notes that are critical or high, or that two reviewers agree on, are **revised automatically** and the final gate re-runs; everything else is in `books/<slug>/feedback/panel-<date>.md` for you to accept or ignore.

**What Claude can write.** Every book is drafted by Claude, so plots stay inside Anthropic's usage policies: dark subjects are fine; sexual content involving minors, graphic sex, real-world harm instructions, promotion of real extremist groups and sexual or defamatory content about real people are not. The book interview, the spec review and the outline review catch it before drafting and propose the writable version (closed door, the result instead of the recipe, a fictional group or person); a spec can't be accepted with an open finding.

## Long books and compaction
The write loop never reads prose itself; drafting, judging and summarizing happen in fresh subagents, and every step is written to disk (`.sir/runs/book/loop.json`, the bible, summaries, review handoffs). A compaction at any point loses nothing: the state spine re-grounds the session and `/sir-book:write` resumes where it stopped.

## Develop
`npm run check` (lint + unit tests) · `npm run e2e` (live headless sessions with both plugins; costs tokens). Design: [SPEC-v3.md](https://github.com/carlospliego/sir/blob/main/SPEC-v3.md) §5.
