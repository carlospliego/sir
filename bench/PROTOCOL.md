# G2 bench protocol

Decides whether sir's ceremony buys quality over plain Claude Code (GAPS.md G2, docs/roadmap.md step 5). Written 2026-11-09, **before any run**: the cases, the runs, the scoring and the decision rule below are fixed now and change only through a PR the owner reviews.

## Cases
The first bench (lru, inventory, invoice, 18 runs) hit a ceiling: both arms passed every hidden test. These cases are built from the misses sir's verifiers caught in project A, so they hold traps a careful implementer can still walk into. Each one combines several traps in a small app.

| Case | Split | Traps (from catch pairs) | Hidden tests |
|---|---|---|---|
| `orders` | seen | a two-step state change both in the history (catch-transition); a close reason recorded at close, not back-filled by settle (catch-step); a mutex that really waits (catch-blocking) | 13 |
| `ledger` | seen | an invariant after **every** scenario, refunds included (catch-param); a repeated poll that changes **no** table (catch-snapshot) | 12 |
| `toolkit` | held-out | a strict decimal parser's edge cases (catch-heldout-decimal); pagination at exact multiples (catch-heldout-pages); exact retry delays (catch-heldout-retry) | 13 |

**Seen** cases come from catches sir's verification suite is calibrated on, so they may favour sir. **Held-out** comes from the three pairs written blind. When the two disagree, the held-out result decides.

`catch-stale` is left out: its trap is a task contract that contradicts a doc, and a bench brief must be passable from the brief alone (`test/bench.test.js`).

## Runs
1. **Pilot (plain only, discarded):** `node scripts/bench.js orders ledger toolkit --arms plain --runs 2`, about $1. If plain scores 100% on both runs of **every** case, stop: the cases are too easy and the sir arm is not run (it would cost about $40 to learn nothing). Harder cases come first.
2. **Bench (fresh runs only):** `node scripts/bench.js orders ledger toolkit --runs 3`. That is 9 sir runs and 9 plain runs, in auto mode with no user plugins, graded by hidden tests neither arm sees. Pilot rows in `bench/results.jsonl` are not counted; the analysis uses only rows after the bench's start time.
3. **Expected cost:** sir about $3–5 a run (the first bench averaged $3.01 on smaller briefs), plain about $0.15. Total about **$30–50**, plus about $1 for the pilot.

## Pilot result (2026-11-09): stopped at the ceiling
Plain Claude Code (sonnet) passed every hidden test in all 6 pilot runs: `orders` 13/13, `ledger` 12/12 and `toolkit` 13/13, twice each, at about $0.09 and 22 s a run ($0.55 in all). Under the rule above, the sir arm was not run. Small, fully specified features, even with the traps project A's verifiers caught, are within plain Claude's reach, so they cannot show whether sir's ceremony buys quality. The question moves to large-codebase, multi-task work: the project A replay in GAPS.md G28, once the code graph exists.

## Second round (written 2026-11-19, before any run)
The first round's cases were single small features, so plain Claude Code passed every hidden test. This round's cases are changes to an existing app of 10–11 modules (600–800 lines) that call each other, each asking for 4–5 changes, with traps that cross modules.

| Case | Split | Traps | Hidden tests (base passes) |
|---|---|---|---|
| `helpdesk` | seen | the current status follows the latest-dated change, not the last recorded; a daily report by local date across daylight saving time; an error naming every allowed stage, even for stages no kind has; a notification module that dedupes forever, so a second reopen and a reassignment back must still notify; a cached open count kept right through every path | 36 (6) |
| `scheduler` | held-out | written blind by a fresh agent that could not read the catch suite: buffers that must hold in another module's free-slot search, a weekly quota checked by every path that books, an all-or-nothing series that leaves no trace, a late-cancel boundary, and regressions | 38 (10) |

**Seen** `helpdesk` uses bug classes the catch suite now holds (`catch-recorded-order`, `catch-local-day`, `catch-error-lists`), so it may favour sir. **Held-out** `scheduler` decides when the two disagree.

**Runs.**
1. **Pilot (plain only, discarded):** `node scripts/bench.js helpdesk scheduler --arms plain --runs 2`, about $1. If plain scores 100% on both runs of both cases, stop: the cases are still too easy, and the sir arm is not run.
2. **Bench (fresh runs only):** `node scripts/bench.js helpdesk scheduler --runs 3`, 6 sir runs and 6 plain runs, scored and decided by the rules below (held-out = `scheduler`, seen = `helpdesk`). Pilot rows are not counted.
3. **Expected cost:** sir about $4–7 a run on these larger briefs, plain about $0.30. Total about **$25–45**, plus the pilot.

**Pilot result (2026-11-19): stopped at the ceiling again.** Plain Claude Code (sonnet) passed every hidden test in all 4 pilot runs: `helpdesk` 36/36 and `scheduler` 38/38, twice each, at about $0.35 and 90 s a run ($1.41 in all). Under the rule above, the sir arm was not run. Ten-module apps with cross-module traps do not separate the arms either, as long as the brief states everything the hidden tests check: a capable model that reads the whole brief passes. What could separate them is work where that does not hold: a codebase too large to read whole, a brief that leaves real decisions open, or a long run of dependent tasks. That is the G28 replay of a real project's past tasks, scored by acceptance tests written blind from its spec.

## Scoring
A run's score is the share of hidden tests it passes (`passed / reference total`). A run that left no branch is graded at HEAD and still counts. For each arm, report the mean score per case, the pooled mean, cost and wall time.

## Decision rule (decided in advance)
Let Δ be sir's pooled mean score minus plain's, in percentage points. Compute it for the held-out case and for the seen cases separately.
- **sir better:** Δ ≥ +5 on held-out, and sir is not worse on any case. → Continue. Build the ablation next (sir with a single independent critic instead of the per-AC verifier and refuter fan-out), then the ceremony cuts, each gated by this bench.
- **No difference:** |Δ| < 5 on held-out. → sir's claim narrows to records, safety and hands-off throughput. Small supervised changes go to plain Claude Code, and the ceremony cuts (G20, G6) become urgent.
- **plain better:** Δ ≤ −5 on held-out. → Stop and investigate before any other sir work.

With 3 runs an arm, a 5-point difference is about one hidden test in one run; the rule is a decision aid, not a significance test. If the result is within one test of a boundary, report it as such and ask the owner whether to add runs.

## Not in this bench
- **The ablation** needs a switch that runs verification without the refuter. sir has none today, and adding one touches verification (catch suite, owner review), so it waits for a "sir better" outcome.
- **G1's audit of real tasks** stays separate: this bench measures a delta, not real-use verdict accuracy.
