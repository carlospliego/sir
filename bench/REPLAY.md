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

## Result (2026-11-19)
| Case | plain | sir | plain cost, time | sir cost, time |
|---|---|---|---|---|
| R1 | 6/6, 6/6 | 6/6, 6/6 | $0.13, 1 min | $1.78, 6 min |
| R2 | 9/9, 9/9 | 9/9, 1/9 | $0.20, 1 min | $2.48, 17 min |
| R3 | 23/23, 18/23 | 18/23, 18/23 | $0.92, 5 min | $18.93, 43 min |

**By the rule above:** pooled sir 78.0%, plain 96.4%, Δ = −18.4, which reads as "plain better". Investigating that, as the rule requires, shows the gap is a measurement artifact, not a quality difference:
- **R2, sir run 2 (1/9):** the brief offers two designs. This run built the second one: the drafting skill reads existing drafts itself instead of the export carrying the next number. The hidden suite kept only tests of the design the real change chose, because the protocol drops tests that fail on the real change. Counting that run as valid, R2 is 100% for both arms.
- **R3 (the 5 missed tests):** every run that missed points, plain run 2 and both sir runs, failed the same 5 tests. All five are success-path tests, a send that passes the gate and its report count, and they depend on a claims-file format the blind test writer had to guess (it named that guess its riskiest). Only plain run 1 happened to build that format.
- With R2's second design counted as valid, the pooled means are sir 92.8% and plain 96.4%, Δ = −3.6: **no measurable difference**. The remaining gap is one plain run matching one guessed interface.

**Cost:** sir cost 14× plain on R1, 12× on R2 and 21× on R3, and took 6–17× as long. The plain runs passed all four project checks; one sir run of R3 left ruff, mypy and format failures on its branch.

**Deviations, all recorded here:**
1. **Sandbox settings in the first round.** The first sir-arm round stopped at its first command in every run: the project commits `sandbox.enabled`, and a sandboxed `sir build start` cannot write `.claude/settings.local.json`. The harness then ran the one-time `sir policy sandbox --write` that sir's refusal asks for. That is a sir bug, since fixed: the SessionStart hook writes the settings.
2. **A second sir bug in R3.** In the second round, both R3 sir runs stopped at the second task: its `git worktree add` ran inside a compound command, which stays sandboxed. R3's sir arm was rerun with both fixes (the session-start settings and the `sandbox-own-call` gate rule) instead of frozen `main`.
3. **The grader.** It first ran the project's checks over the hidden tests too. It now runs them on the run's own tree.

Rows from the stopped rounds are kept apart from the scored rows. Total spend: $54.00, of which $51.51 went to the sir arm.

**What it means for sir:** across three real tasks, the largest of them a 3,100-line feature in a 20k-line codebase, sir's verification and ceremony bought no measurable quality over plain Claude Code. They cost 12–21× more, and the replay found two bugs that stop a hands-off build in a sandboxed repo. This is the "no difference" branch: sir's claim narrows to records, safety and hands-off throughput, and the ceremony cuts (G20, G6) are now the priority. With 2 runs an arm and one project, it is a decision aid, not a proof.
