# Evals

Each directory here is one eval case: `prompt.md` (frontmatter and the prompt), `graders/*.md`, and a scaffold (`scaffold.from`, plus `scaffold.extra.sh` for what the case adds; `scripts/build-eval-scaffolds.js` generates `scaffold.sh`). Run cases locally with `node scripts/e2e.js <case>...`: `claude plugin eval`'s sandbox cannot run git on macOS (the xcrun shim behind `/usr/bin/git` cannot write its cache), and sir is git-native, so there review sees no files and verification cannot size a change.

## The catch suite

The rule it guards (`.claude/CLAUDE.md`): never weaken a check that produces a verdict to save money or time.

**Cases.** Each mirrors a real catch, in generic code, and has a twin with the bug fixed:
- `catch-*` (tag `catch`): verification must FAIL (or UNCLEAR) a bug the producer's own green tests miss. The six main pairs come from the catches project A's records lost; `catch-heldout-*` were written blind by a fresh agent from one-paragraph descriptions, to show whether the suite is overfitted. `catch-recorded-order`, `catch-local-day` and `catch-error-lists` (tag `project-c`) come from a second project's real runs: a status that followed the last-recorded change instead of the latest-dated one (a refuter catch), a daily count with a fixed UTC offset across daylight saving time (a contract error the session found), and an error message an early generic check kept from naming the allowed values (a refuter catch). Their baseline is 5/5 each. They join the pooled check only (`gating: false`): gating them would loosen the per-case cut from 2 to 1 for 16 other cases, so the owner decides how they gate.
- `review-catch-*` and `plan-catch-*` (tag `catch-review`): what verification cannot catch by design. Phase review must find an interaction across tasks (one module undoing another's safety gate), and plan review must find an AC weaker than its spec. Both mirror a real cross-module bug.
- A twin must PASS with the full verifier and refuter, or pass review without the finding. A verifier that refutes everything fails the twins.
- **The two review twins are parked** (tag `catch-review-pending`, not in the gate). Their baseline failed 5/5 twice. Review upheld real gaps in the twins themselves, and their regex grader fails a twin on any upheld finding near booking and "confirm", which includes legitimate side findings. The fix is in `docs/roadmap.md`: an LLM judge asking the one precise question, plus closing the twins' real gaps, then a baseline.

`test/catch-pairs.test.js` proves every verification and code-review pair's premise without a model. Both variants' checks are green, and a hidden oracle (`scripts/eval-scaffolds/pairs/<pair>.oracle.js`) fails on the bug and passes on the twin.

**The gate.** `npm run pr-check` runs `node scripts/catch-suite.js gate` when a branch touches what a tag guards (`GATES` in `scripts/catch-suite.js`): verification paths run the `catch` cases, and review and planning paths run the `catch-review` cases. A gate whose guarded files are unchanged since it last passed is skipped (`.sir/runs/catch-passes.json`; `--force` runs it anyway), so re-running `pr-check` after an unrelated fix costs nothing. Each case runs 3 times. A case at 1/3 or worse gets 3 more runs and fails at its computed cut. Misses are also pooled across cases, and over the last three gated PRs (history in `.sir/runs/catch-history.jsonl`). `scripts/eval-thresholds.js calibrate` computes every cut from the baseline in `evals/thresholds.json`, so unchanged sir fails a PR less than 5% of the time. That file changes only through a PR the owner reviews. Never edit a case, a grader or a threshold to make a run pass.

**What it can and cannot see.** Each case's reliability is estimated conservatively from the baseline: 10/10 counts as 0.92, 5/5 as 0.86.
- A verification case collapsing to 30% is caught about 68% of the time, and one collapsing to 10%, 96%.
- A review case (5-run baseline) collapsing to 30% is caught 42% of the time; review cases lean on the pooled and drift checks.
- A broad drop across the verification cases, from about 90% to 70%, is caught about 74% of the time by the pooled check.
- A small drop in one case (90% to 75%) is **not** detectable at 3 runs.

Most cases score 10/10, so they may be easier than real catches: Project A's 6 catches came from about 360 checks. The suite catches a regression that breaks verification or review; it does not measure how subtle a catch sir can make. The G2 bench is for that.

**Weaknesses the baseline found** (cases below the per-case floor gate only through the pooled checks):
- `catch-stale-ac` (7/10): in 3 runs the orchestrator recorded the AC's verdict itself, without a verifier.
- `catch-assert-after-wrong-step-twin` (8/10): in 2 runs the verifier returned two JSON blocks (a FAIL, then a self-corrected PASS), and correct work was recorded UNCLEAR.

Each gets a fix in sir with its case as the failing eval (the first ships with recording every verification round).

**Weekly.** `npm run catch:weekly` runs every case of both tags, whatever changed. The model behind the agents drifts, and changes to the suite's shared code run only the verification cases per PR. Scheduling it is GAPS.md G17.

**Cost.** About $0.15 a verification run and $1 a review run. A gated PR pays once: about $8 for the verification cases, plus $12 only if it changes review or planning. A weekly run is about $20.
