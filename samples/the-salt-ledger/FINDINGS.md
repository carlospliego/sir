# Pipeline findings from The Salt Ledger run

What the 12-chapter run that wrote this book (2026-10-20, `evals-live/book-e2e-long`) showed about the pipeline's quality and spend, and the changes it suggests. Costs are API-equivalent.

## The run

- **Setup:** Opus drafted and checked at high effort; Sonnet orchestrated and kept the bible and summaries.
- **Result:** every gate passed and the compile check was clean. Blind quality judges (median of three) scored prose 8, character 7, plot 7, pacing 7, continuity 9, spec fidelity 9.
- **Cost and time:** about $393, including a finishing session, over about 12½ hours. The case's hourly session cap caused about 14 restarts; the run hit the case's 12-hour limit in the last re-check and was finished by hand.

## Where the money went

| Stage | Cost | Share |
|---|---|---|
| Final gate | $138 | 35% |
| Reader panel, almost all of it the whole-book re-check after its edits (its readers cost $7) | $126 | 32% |
| Chapter gates (drafting, review, verification, bible, summaries) | $104 | 26% |
| Act gates | $20 | 5% |
| Main sessions | $5 | 1% |

**By kind of token:** output was $153, mostly the checkers' reasoning, and cache writes were $166. The run used 1,652 short-lived agents, and each one caches what it reads. Subagents already use the 5-minute cache.

**By agent:**

| Agent | Count | Cost |
|---|---|---|
| Review specialists | 214 | $94 |
| Continuity readers | 120 | $87 |
| Validators | 496 | $62 |
| AC verifiers and refuters | 574 | $48 |
| Gate runners | 32 | $35 |
| Drafter | 95 | $26 |

Checking is about 85% of the spend. Drafting is about 7%.

## What the whole-book reads found

| Continuity read | Findings |
|---|---|
| Final gate, round 1 | 9 (3 medium) |
| Round 2 | 10 low |
| Restart of the gate (an interruption, not a new round) | 5 low |
| Re-check after the panel's edits | 10 low |
| Last round | 1 low |
| Standalone read of the finished book, no repairs | 6 low |

- **Only the first read had anything that blocked.** Every fresh read of the book, the finished one included, finds about 5–10 small lows, such as "six baskets on the shelf, but only two were ever shown". Another full read doesn't converge; it samples that background again.
- **The panel's edits didn't cause the re-check's findings.** The panel changed a few sentences in chapters 3, 7, 9, 10 and 12. The re-check's findings cite chapters 2–11, mostly ones the panel never touched.

## Proposed changes, ranked by saving

| # | Change | Saving per 12-chapter book | How to confirm |
|---|---|---|---|
| 1 | After the panel's edits, re-check only the edited chapters and their neighbours, from the continuity ledger saved at that point, instead of re-running the whole final gate. | about $35–45 | A break planted in a panel edit is still caught. |
| 2 | Final-gate rounds after the first re-read only the changed chapters and their neighbours. Round 1 stays a full read. | about $15–20 per extra round | `continuity-recall-real`, and a case where a revision breaks a neighbouring chapter. |
| 3 | One validator takes every finding in the same chapters, with the same number of independent votes, instead of one agent per finding. | about $25–35 | `validator-contradictions`, `chapter-gate-catches` |
| 4 | One verifier and one refuter per task, instead of one per acceptance criterion. | about $20–25 | The core verify evals |
| 5 | Medium effort for validators and acceptance-criteria checks; the continuity readers stay on high. | about $15–30 (uncertain) | The same evals, at medium against high |
| 6 | Panel: drop the "info" notes (34 of 71) before validation, and cap the author report at the top 15. | about $8; a readable report | — |
| — | Already done: a resumed final gate continues its round instead of starting over. | about $30 | Unit and lint tests |

**Together:** roughly $390 down to $240–270 per 12-chapter book, with the same first full read and the same repair rules. One full continuity read costs about $22–25 for the readers and $5–10 for validation; the manuscript review is about $9 a round. The detailed design for 1 and 2 is in [`plans/targeted-rechecks.md`](../../plans/targeted-rechecks.md).

**Two cheap quality changes, made before or outside the prose:**
- **An agency check in the outline review.** In both test books the judges said the solution arrives through confessions and witness speeches rather than the heroine's own discovery. Plot and character were the lowest scores.
- **A repetition check for verbal tics** in the mechanical pass, such as "She did not look" and "the way you would…".

## Bugs this run and its shakedowns found, now fixed

- **The final gate started over on every resume.** It re-read the whole book even after a round with nothing blocking and every repair done.
- **The long cases' hourly session cap** restarted the final gate every hour. Now capped at four hours, with the two forced interruptions kept.
- **`review init` called twice left empty duplicate runs.** An identical run that hasn't started is now reused.
- **Review specialists drafted on the writer's model.** They are now in the check tier.
- **Spawns that left out their model ran on the session's model.** A hook now fills in the routed model and effort.
- **Act and manuscript reviews left upheld mediums as notes.** They are now repaired.
- **The e2e auto-continue dropped a flag** and crashed after the continued case.
