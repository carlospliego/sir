# Real-project replay protocol (GAPS.md G2, G28 step 3)

Written 2026-11-19, **before any run**. Two bench rounds of self-contained briefs hit the ceiling: plain Claude Code passed every hidden test (bench/PROTOCOL.md). A brief that states everything the tests check does not separate the arms. This replay uses finished tasks from a real project, where the brief does not state everything: a 20k-line codebase too large to read whole, and a feature brief of a few lines that leaves the design to the implementer.

## Cases (project C, Python, about 100 modules)
| Case | Size | Brief both arms get | Real change |
|---|---|---|---|
| R1 | small | the task's contract (3 criteria) | 2 files, about 70 lines |
| R2 | medium | the task's contract (2 criteria), a bug across two commands | 7 files, about 150 lines |
| R3 | feature | the project's own 19-line brief and the specs already in the repo; the real run planned 4 tasks from it | 37 files, about 3,100 lines |

Each run starts from the commit before the real work, cloned with no later history.

- **sir arm:** loads a frozen copy of sir `main` (809da53) and runs `/sir:build` on the brief, with a local origin and the gh stub.
- **plain arm:** gets the same tree with sir removed (the plugin setting, `.sir/`, and the `/sir:` lines in CLAUDE.md), and is told to implement the brief, make the checks pass and commit on a branch.

Both arms run sonnet in auto mode, and nobody answers.

## Scoring
- **Hidden tests:** a fresh agent writes acceptance tests per case from the brief and the base tree only. It never sees the real change.
  - Tests that fail on the real change are dropped: they test a reading the project did not take.
  - Tests that pass on the base are dropped too: they test nothing new.
  - What is left is the case's hidden suite.
- **Score:** the share of the hidden suite a run passes. The project's own pre-existing tests are reported as a regression check (green or not), not scored.
- Per arm, report the mean per case, the pooled mean of the three case means, cost and wall time.

## Runs
2 runs per case per arm: 12 runs in all.

**Expected cost:** sir about $3–6 on R1 and R2 and $12–25 on R3; plain about $0.5–2. Total about **$45–75**, plus about $3 for writing the hidden tests.

## Decision rule (decided in advance)
Δ is sir's pooled mean minus plain's, in percentage points.
- **Δ ≥ +5, and sir is not worse on any case:** sir's ceremony buys quality on real work. Keep it; cut cost next.
- **|Δ| < 5:** no measurable quality difference on real work either. sir's claim narrows to records, safety and hands-off throughput, and the ceremony cuts (G20, G6) become urgent.
- **Δ ≤ −5:** stop and investigate before any other sir work.

With 2 runs an arm this is a decision aid, not a significance test. A result within one hidden test of a boundary is reported as such.

Only aggregate scores, counts and costs come into sir. The project's code, briefs and tests stay outside this repo.
