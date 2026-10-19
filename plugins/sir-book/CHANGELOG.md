# Changelog

All notable changes to this plugin are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: SemVer (kept in step with the `sir` core it depends on).

## [Unreleased]

### Changed (from the 12-chapter live run, `evals-live/book-e2e-long`)
- Continuity pass: the ledger records each event's where, when and who, how each character learned what they know, stated distances, and open setups; recollections are checked against them (`retelling-drift`), and setups unanswered at the last chapter are `dangling-setup` findings.
- A thread is the question the reader holds, not the object it hangs on; at the act gate, an unanswered question with no payoff beat left is high (so it is fixed, not left as a note).
- Gate runners finish their own loose ends — outline conflicts, unplanned answers, stray tasks (`sir task drop`) — and the write loop never repairs anything itself; `loop.orchestrator_writes: [".sir/**"]` makes the policy gate enforce it.
- The write loop continues by itself after each usage-limit reset: a session that hits the limit mid-book hands the loop to the core's background driver (`sir loop run`), which waits for the reset and carries on; `/sir-book:write --unattended` starts it that way from the beginning. A session resumed by the author takes over from a driver that is only waiting (`sir loop stop`).
- `/sir-book:outline` suggests writing in a fresh session or after `/compact`.

### Added
- `evals-live/book-e2e-long`: a 12-chapter, three-act novella end to end across capped sessions, with forced interruptions mid chapter 6 and mid final gate, the main session's context held flat per chapter, and whole-book judges. Run by name; `scripts/build-eval-scaffolds.js` now generates `evals-live/` scaffolds too.

## [3.0.0] — 2026-10-17

First release (SPEC-v3 §5): write an author's fiction books end to end from their specs. Depends on `sir` ^3.0.0.

### Added
- **Author repos.** One repo per author holds every book: `author/` (shared context), `books/<slug>/` per book, optional `series/<slug>/`. One active book (`book.js use`, `--book`); chapter task ids are global and find their own book; each book is written and shipped on `book/<slug>`.
- `/sir-book:init-author`: structured interview → `author/author.md` (identity, themes, lines), `author/style.md` (voice, banned phrases for every book), `author/personas/` (audience personas), `author/panel.yaml` (reader panel and models); drafts are applied by `book.js accept-author` only on the author's yes. Also initializes the sir core with the book kit.
- `/sir-book:init-book "<title>"`: creates the book, structured interview (genre, comps, length, premise, readers, must / never / ending, series), spec review, `accept-spec` on the author's yes. `/sir-book:spec` revises an existing spec. `/sir-book:outline`, `/sir-book:write` (the whole loop, no stops until the end), `/sir-book:compile`.
- The book kit (`kit/kit.yaml`): drafter confined to its chapter; specs and `author/` write-protected; read-only continuity and panel readers; bible-keeper (book and series bibles) and summarizer confined to their folders.
- Story bible (characters, world, timeline, threads, style, glossary), merged with the series bible for a series book, and `book-check.js`: word count, name spellings, banned phrases (author's + book's), contradicted facts, repetition, thread payoffs, timeline order (per book, and across the series), exits, voice.
- Gates. **Chapter:** checks, quote-verified beats, chapter review panel, then bible sync with a re-check, summary, checkpoint commit. **Act:** act review. **Final:** whole-book checks, manuscript review, and an in-order continuity pass in chunks with a stored ledger (who knows what, where everyone is, wounds and objects), starting from the previous book's ledger in a series. Findings become revision tasks with regressions; the final gate re-runs until clean or the repair cap stops the loop with an exhaustion report.
- **Reader panel** after the final gate: developmental editor (opus), line editor (sonnet), copy editor (haiku), genre specialist (opus), sensitivity & authenticity reader (opus), acquisitions editor (sonnet) and one target reader per persona (sonnet), from `author/panel.yaml` (editable; custom reviewers allowed) via the core's `roster_command`. Each reads the book in order in chunks on its own model; critical/high or corroborated notes are revised automatically and the final gate re-runs; the rest go to `books/<slug>/feedback/panel-<date>.md`.
- **Feasibility** (SPEC §5.9): spec and outline reviews have a `feasibility` specialist for plots Claude can't write under Anthropic's usage policies, with a writable alternative; `accept-spec` refuses while one is open; the drafter and the book interview carry the rule; lint checks it is in place.
- **Context isolation:**
  - `/sir-book:write` is a thin loop. Each unit (a chapter's gate, an act gate, the final gate, the reader panel) runs in a `sir-book:gate-runner` agent in its own context, and only a small JSON hand-off comes back. Lint checks that the write skill never runs a gate inline.
  - Measured in the end-to-end book: the orchestrator grows about 1.2–1.5k tokens per chapter (it was 40–70k before), and the e2e case fails above 12k.
- Loop state in `.sir/runs/book/loop.json` (tagged with its book), which drives the spine after compaction and the core's Stop guard.
- Book receipt in the ship PR body (`book.js receipt --md`); `compile` writes `books/<slug>/manuscript/book.md`, plus other formats when pandoc is installed.
- Eval suite: author and book inits, outline, outline gap, chapter gate (draft, seeded errors, dependency block), final continuity, series continuity, reader panel, feasibility, loop exhaustion, compile, ship, and the end-to-end book with forced compactions.
