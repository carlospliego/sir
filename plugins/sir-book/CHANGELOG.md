# Changelog

All notable changes to this plugin are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: SemVer (kept in step with the `sir` core it depends on).

## [Unreleased]

## [3.0.0] — 2026-10-17

First release (SPEC-v3 §5): write a fiction book end to end from the author's spec. Depends on `sir` ^3.0.0.

### Added
- `/sir-book:init` (scaffolds the book repo and vendors the kit via `/sir:init`), `/sir-book:spec` (interview, spec review, `accept-spec` on the author's yes), `/sir-book:outline` (outline review, then chapter contracts: every beat an AC, plus a mechanical gate), `/sir-book:write` (the whole loop, with no stops until the end), `/sir-book:compile`.
- The book kit (`kit/kit.yaml`): drafter on a `book/draft` branch, confined to its chapter; the spec is write-protected; a read-only continuity reader; the bible-keeper and summarizer are confined to their folders.
- Story bible (characters, world, timeline, threads, style, glossary) and `book-check.js`, which runs word count, name spellings, banned phrases, contradicted facts, repetition, thread payoffs, timeline order, exits and voice.
- Gates. **Chapter:** checks, quote-verified beats, chapter review panel, then bible sync with a re-check, summary, checkpoint commit. **Act:** act review. **Final:** whole-book checks, manuscript review, and an in-order continuity pass in chunks with a stored ledger (who knows what, where everyone is, wounds and objects). Findings become revision tasks with regressions, and the final gate re-runs until clean or the repair cap stops the loop with an exhaustion report.
- Loop state in `.sir/runs/book/loop.json`, which drives the spine line after compaction and the core's Stop guard.
- Book receipt in the ship PR body (`book.js receipt --md`); `compile` writes `manuscript/book.md`, plus other formats when pandoc is installed.
- Eval suite: init, outline, outline gap, chapter gate (draft, seeded errors, dependency block), final continuity, loop exhaustion, compile, ship, and the end-to-end book with forced compactions.
