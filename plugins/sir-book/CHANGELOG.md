# Changelog

All notable changes to this plugin are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: SemVer (kept in step with the `sir` core it depends on).

## [Unreleased]

### Changed (from the 12-chapter live run, `evals-live/book-e2e-long`)
- Continuity pass: the ledger records each event's where, when and who, how each character learned what they know, stated distances, and open setups; recollections are checked against them (`retelling-drift`), and setups unanswered at the last chapter are `dangling-setup` findings.
- A thread is the question the reader holds, not the object it hangs on; at the act gate, an unanswered question with no payoff beat left is high (so it is fixed, not left as a note).
- Gate runners finish their own loose ends — outline conflicts, unplanned answers, stray tasks (`sir task drop`) — and the write loop never repairs anything itself; `loop.orchestrator_writes: [".sir/**"]` makes the policy gate enforce it.
- `/sir-book:write` tells the author once to turn on Claude Code's *Continue automatically at usage limit* (user settings), so a long book picks up after each usage-limit reset in the same session.
- `/sir-book:outline` suggests writing in a fresh session or after `/compact`.
- The final continuity pass revises every upheld finding, low ones included (`revise_on`; an upheld "24 vs 25 years" left as an author note stayed in the finished book), while only medium and up force a whole re-read (blocking on lows never converged: each fresh read finds another). Medium findings get three validators.
- The final gate runs the mechanical pass, manuscript review and continuity pass every round even when an earlier one already blocks (a round that skipped the continuity pass missed a break against book 1).
- A revision task's AC is that a reader can no longer infer the break: a revision renamed "old Petra Lunn" to "an old woman" on the same step, still alive.
- Running long is a warning, not an error: a chapter over its range or a manuscript over its target +15% is reported, never repaired (the drafter never cuts what the story needs to fit a count). Too short stays an error.
- Continuity proof standard (continuity pass and chapter review): a difference a careful reader would stop at is a break unless a line in the book settles it.
- `/sir-book:write`: the author's approval runs `/sir-book:compile` (it only suggested it), and a resume at `awaiting-author` takes the author's message as the answer instead of asking again (14 compacted resumes re-asked; `evals/write-approve-compiles`).

### Added
- Model tiers for the book's agents (kit.yaml `models`): the drafter, bible keeper, summarizer and continuity reader are `implement`; the gate runner is `orchestrate`. Book skills pass each agent's routed model and effort when spawning it.
- `evals-live/continuity-recall-long`: the final continuity pass alone over a finished 12-chapter book with four quiet contradictions planted in its last two chapters, for comparing models and effort on long-range continuity.
- `evals-live/book-write-compare` and `scripts/book-compare.js`: the same spec, outline and contracts written under different models and effort, then compared blind — rubric scores, a contradiction audit and pairwise verdicts in both orders — with cost and time per setting. For choosing models, run by name, a few times.
- `evals-live/book-e2e-long`: a 12-chapter, three-act novella end to end across capped sessions, with forced interruptions mid chapter 6 and mid final gate, the main session's context held flat per chapter, and whole-book judges. Run by name; `scripts/build-eval-scaffolds.js` now generates `evals-live/` scaffolds too.
- `evals/validator-contradictions`: seven continuity findings from that run's finished book, all rejected by its validators; the four real contradictions must be upheld and the three the text answers rejected.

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
