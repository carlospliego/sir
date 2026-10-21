# Plan: targeted continuity re-checks

**Status:** proposed, 2026-10-21. It comes from the 12-chapter Salt Ledger run (`samples/the-salt-ledger/FINDINGS.md`).

## Problem

The final gate's continuity pass reads the whole book in order: three readers (knowledge, timeline, objects), each taking two chapters at a time and carrying a fact ledger, plus a seams reader. One full read costs about $22–25 for the readers and $5–10 for validating what they find, and takes 30–40 minutes.

In the run, the book was read in full five times, plus a standalone read afterwards. Only the first read found anything that blocked:

| Read | Findings |
|---|---|
| Round 1 | 9 (3 medium) |
| Round 2 | 10 low |
| Restart (fixed in e8170d7) | 5 low |
| After the panel | 10 low |
| Last | 1 low |
| Standalone, on the finished book | 6 low |

The later reads were re-checking small edits, and their findings were mostly in chapters the edits never touched. The panel changed a few sentences in chapters 3, 7, 9, 10 and 12, and its re-check's findings cite chapters 2–11. Every fresh read of a 12-chapter book finds about 5–10 minor lows, so a full re-read samples that background again rather than checking the edits.

## Goal

After round 1, re-check what changed, not the whole book:

- **Plan 1:** after the reader panel's revisions.
- **Plan 2:** in final-gate rounds 2 and later.

It must catch the same breaks an edit can cause:

- **Local:** the edited passage against what's around it.
- **Backward:** the edit against earlier chapters.
- **Forward:** the edit against later, unchanged chapters. For example, a fix in chapter 3 says the boards went up on the 10th, and chapter 10 still says the 11th.

**Unchanged:**
- Round 1 is a full read.
- The repair rules stay the same: `revise_on`, block on medium.
- The manuscript review still runs every round, from summaries and targeted passages (about $9 a round).
- The mechanical pass still runs.

## Design

### 1. The core keeps a ledger at each chunk boundary (`plugins/sir/lib/review.js`)

Today a chunked specialist's handoff file keeps only the latest handoff. The change:

- **Keep a copy after every chunk**, in `<specialist>.handoff.json`:

  ```json
  "boundaries": [{ "after": "<last file of the chunk>", "handoff": { … } }, …]
  ```

  These are small: a ledger is a few kilobytes.
- **`sir review seed <profile> <run_id> <specialist> --from <earlier run_id> --before <file>`** seeds the new run's reader with the earlier run's ledger from the last boundary before `<file>`. Without one, it seeds empty, which is the same as starting from chapter 1.
- **`review init` records `head`** (the commit SHA) in `run.json`, so a later step can tell what changed since the review.

This stays domain-neutral: it works the same for any chunked, in-order review.

### 2. The book plans the re-check (`plugins/sir-book/kit/bin/book.js`)

`book recheck plan --since <continuity run_id>` returns:

- **`changed`:** the chapter files changed since that run's `head` (`git diff --name-only`).
- **`windows`:** each changed chapter plus one chapter on each side. Windows that overlap or touch are merged, and a window never reaches past the book's ends. Each window has `seed_before`, its first file, and is read in order the same way a full pass is.
- **`changes`:** for each changed chapter, the diff hunks (`git diff -U0`) with line numbers. This is the forward check's input.
- **`full`:** true when the changed chapters together cover more than half the book. Then the re-check is a normal full read, because windows would save little.

### 3. The continuity readers' re-check mode (book kit briefs)

A re-check run gives each in-order reader its window, seeded from the earlier run's boundary, plus the `changes`. Each reader:

- **reads its window in order, as usual.** This covers the local and backward checks, since the ledger carries the book up to the window.
- **does the forward check.** For every fact a change added, removed or altered (a name, a date or weekday, a time or tide, an object's place or owner, who knows what), it greps the rest of the book for that fact and checks every mention, applying the same proof standard. The diff is small, so this is a few targeted reads, not a book.

The seams reader reads only the windows' chapter joins.

### 4. The gate runner uses it (`plugins/sir-book/agents/gate-runner.md`)

- **Final unit, rounds 2 and later:** step 3 becomes `book recheck plan --since <the previous round's continuity run>`. Then `sir:review continuity --paths <the windows' files>`, with each reader seeded `--from` that run and `--before` its window, plus the changes. When `full` is true, it's a normal full pass.
- **Panel unit, step 4:** the re-check after the panel's revisions works the same way, with `--since` set to the last continuity run of the final gate.
- **`book final record`** also records each round's continuity `run_id`, so a resumed gate knows what `--since` is.

## Tests and evals (failing first)

**Unit tests:**
- **Core:**
  - boundaries are kept after each chunk;
  - `seed --from --before` picks the right boundary, and an empty seed before chapter 1;
  - `head` is recorded.
- **Book, `recheck plan`:**
  - neighbours, with merging and clipping at the book's ends;
  - the `full` threshold;
  - hunks with line numbers;
  - a commit that touches only summaries or the bible changes no windows.
- **Lint:** the gate runner's final and panel units call `book recheck plan` for rounds 2 and later, and the continuity briefs carry the forward check.

**Live evals (new, from the Salt Ledger book):**

| Case | What it plants | Must |
|---|---|---|
| `evals-live/recheck-local` | A repair in chapter 9 that contradicts chapter 8 in a place the window covers | be caught |
| `evals-live/recheck-forward` | A repair in chapter 3 that contradicts unchanged chapter 10 (outside every window) | be caught by the forward check |
| `evals-live/recheck-clean` | A harmless repair | find nothing new; cost under a third of a full read |

**Regression:**
- `continuity-recall-real` keeps its recall, since round 1 is still a full read.
- `final-gate-continuity` and `reader-panel` stay green.

## Grading against the Salt Ledger baseline

The change is worth it only if the re-checks catch what a full re-read would, at clearly lower cost, and the finished book is no worse. There are two comparisons, both against `samples/the-salt-ledger/` and the saved baseline data (see *Where the data is*).

### 1. A/B on the same book state (decides whether to ship)

This is a controlled comparison. The same workspace and the same edits are re-checked two ways, so the only difference is the method:

- **Start from the baseline workspace at the point the panel's revisions landed** (commit `b92e65c` onward; the post-panel continuity run was `20261020-173902`).
- **A, full read:** the baseline already has it. The post-panel full read found 10 lows (`.sir/runs/review/continuity/20261020-173902/REVIEW-REPORT.md`), and the cost is in the saved transcripts.
- **B, targeted:** run the new re-check on a copy of the same workspace, `--since` the last pre-panel continuity run.

**Score B on each of these:**

| Measure | Pass |
|---|---|
| Every break the three planted cases (`recheck-local`, `recheck-forward`, `recheck-clean`) put in a changed passage | Caught in all three, in every run (run each case twice) |
| Findings of A located in or next to a changed chapter, or about a changed fact | B finds them all |
| A's findings elsewhere in the book (the background lows) | Not expected. Each fresh full read finds 5–10 of these; the residual read on the finished book found 6. |
| Cost of B against A (`cost-split.js` on both transcripts) | B is at most 40% of A |
| Time of B against A | B is at most half |

**Ship only if every row passes.** If `recheck-forward` fails, switch to the fallback in *Risks* and score again.

### 2. The next end-to-end book (confirms it in use)

The next 6- or 12-chapter run with the change is a different book, because drafting isn't deterministic, so compare rates rather than the same findings:

| Measure | Salt Ledger baseline | New run |
|---|---|---|
| Cost per chapter, all-in | about $33 ($393 / 12) | expected about $27–29 from this change alone |
| Final-gate and panel continuity cost | about $104 for the readers (5 reads, including the restart) | — |
| Quality median (prose, character, plot, pacing, continuity, spec fidelity) | 8, 7, 7, 7, 9, 9 | no dimension lower by more than 1 |
| Residual: a standalone continuity read of the finished book, no repairs | 6 lows, 0 medium or above | 0 medium or above, and lows at most about 10 |
| Upheld findings left unrepaired at the end | 0 | 0 |

**A medium or higher in the residual read is a fail**, whatever it costs: it's a break the targeted rounds let through. Lows are expected at the background rate.

## Where the data is

- **The baseline workspace, kept outside temp:** `/Users/carlos/src/sir-runs/salt-ledger/workspace`, with its trace `workspace.trace.jsonl`. It has every review run under `.sir/runs/review/`, the git history of each revision (`git log` there), and `loop.json`.
- **The residual read's run:** `/Users/carlos/src/sir-runs/salt-ledger/residual-continuity-run/` (6 lows).
- **Per-agent transcripts, which give the costs:** `~/.claude/projects/-private-var-folders-nc-n-vhjx0s0594twfw4pnwjjf40000gn-T-sir-e2e-book-e2e-long-d9zdqQ/<session>/subagents/`. Each `agent-*.jsonl` has its usage, and `*.meta.json` has its `agentType`, `model`, `effort` and `parentAgentId`.
- **Costs:** `node /Users/carlos/src/sir-runs/salt-ledger/cost-split.js <projects dir>` gives the cost by agent type, using the last streamed copy of each message and 5-minute versus 1-hour cache-write prices. To attribute cost to a stage, walk `parentAgentId` up to the `sir-book:gate-runner` and use its `description`.

## Implementation checklist

Each item starts with a failing test or case, and gets committed when green. Run `npm run lint && npm test` before each commit.

1. Core: keep `boundaries` per chunk, `review seed --from --before`, `head` in `run.json`, with unit tests in `plugins/sir/test/review.test.js` and a CHANGELOG entry.
2. Book: `book recheck plan --since` (changed, windows, changes, full), with unit tests in `plugins/sir-book/test/ops.test.js`.
3. Book: the re-check mode and forward check in the continuity briefs (`kit/review/specialists/continuity/*.md`), with a lint test in `kit.test.js`.
4. Book: the gate runner's final unit (round 2 and later) and panel unit (step 4) use `book recheck plan`, and `book final record` keeps each round's continuity `run_id`. Add a lint test.
5. Build `evals-live/recheck-local`, `recheck-forward` and `recheck-clean` from the baseline workspace, with a generator script like `mk-real.js` (a planted edit plus its git commit).
6. Grade A/B (section 1). Report to the owner before going further.
7. Regression: `continuity-recall-real`, `final-gate-continuity` and `reader-panel`.
8. After the owner's go-ahead, the next end-to-end run and comparison (section 2).

## Expected saving

On the Salt Ledger run:
- **The post-panel stage made two full reads,** about $49 for the readers and about $20 for validators. As windows, that's roughly a third.
- **Round 2 of the final gate** was one more full read.

**Together:** about $50–65 off this run's ~$393, and 1–1½ hours. A book that needs more final-gate rounds saves more.

Validator batching, verifier batching and effort are separate plans in `FINDINGS.md`. Plans 3 and 4 there save about as much again.

## Risks

| Risk | Mitigation |
|---|---|
| A change's effect reaches a chapter it doesn't mention, such as a renamed object that's never named again. | The forward check works on facts, not files; and `full` falls back to a whole read for large changes. |
| A stale ledger, if a chapter before the window also changed. A window's seed comes from the earlier run, so it reflects the old text of every chapter before the window. | The earlier change has its own window, whose forward check covers every later mention of what it changed, this window included. The stale part of the seed is exactly what that forward check verifies. |
| The forward check is the new, unmeasured part. | `recheck-forward` is the gate. If it fails, the forward check becomes a full read of the chapters after the window. |
