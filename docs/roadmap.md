# Roadmap: near-perfect solutions at a justified cost

Written 2026-11-08 as a hand-off, so another machine or Claude session can continue. The owner approved this plan after review by the project A and project B sessions. Read this file, then `evals/README.md`, before changing anything.

## Goal and rule

**Goal (owner's words):** sir should produce near-perfect solutions, but balance cost; the owner is not sure the ceremony justifies it.

**Rule:** never weaken a check that produces a verdict (the verifier, the refuter, plan review, phase review, the repair cap, the gate's destructive denials) to save money or time. Save only on ceremony: main-session context, CLI calls, subagent traffic, duplicated specs, gate friction. This is in `.claude/CLAUDE.md`, and `test/quality-floor.test.js` pins it.

**Targets.**
- Quality: the catch suite stays green; sir matches or beats plain Claude on the G2 bench; real repos record their catches.
- Cost: Project A from about $6.60 to about $4.50 per task (−30%); a small change at about $1 instead of $3.

## What the evidence says (aggregate numbers only)

- **Where project A's money went** (74 tasks, about $490 of sir spend):
  - orchestration (main-session context, CLI calls, subagent traffic): 40–50%;
  - implementers: about 18%;
  - phase and plan review: about 15%, which found the worst bugs (#152, #154);
  - verifier and refuter: about 10%, which made 6 catches on 5 tasks, mostly tests weaker than their AC.
- **Main-session context** averaged 236–273k tokens per call. Subagent traffic (handbacks, completion events, prompts) is 28–35% of it; tool output is only 13–17%. There were about 13 sir CLI calls per task.
- **Records erased the catches.** Project A's records showed 0 FAIL and 0 refuted, against 6 catches in its transcripts; project B showed the same pattern. Sessions repaired, re-verified, and recorded only the final all-PASS round.
- **Gate denials, by root cause** (`node scripts/gaps.js denials --repos ../project-a,../project-b`): unresolved shell variables are 26 of project A's 70 and 28 of project B's 104. About 30 in each repo already pass with today's gate.
- **Bench:** small features cost 25× more through sir than plain Claude, with equal results. Whether the ceremony buys quality is unproven; that's the G2 bench (step 5).

## Status

| Branch | What | State |
|---|---|---|
| `feat/catch-suite` | Phase 0, the catch suite | **Merged** (#46), reviewed by the owner. |
| `feat/record-rounds` | Phase 1, honest records | **Merged** (#47). Its `pr-check` found that Claude Code 2.1.319 subagents return through `SubagentHandback`, which left every return unvalidated and unlogged; fixed in the PR. The verification gate went 18/18 at 3/3, lifting `catch-stale-ac` and the assert twin. |
| `feat/gate-vars` | Phase 2, B1+B2 | **Merged** (#48) after `/security-review` and two adversarial rounds (7 bypasses found and fixed, each a test case). Merged by Claude on the owner's instruction to run every phase uninterrupted. Both gates 20/20 at 3/3. Also fixed: shell keywords and zsh's `nocorrect` hid the command after them from every rule. |
| `feat/phase2-friction` (this file) | Phase 2, the rest | `sir task begin`/`finish`, the `cd … &&` lint, the venv bug. |

**Phase 0 contents:**
- 9 verification catch pairs: 6 from project A's catches and 3 held out, written blind.
- 2 review pairs (#152's two halves).
- `test/catch-pairs.test.js`, which proves each pair with a hidden oracle.
- `scripts/eval-thresholds.js`, which computes the pass rule; `evals/thresholds.json` is calibrated from `evals/baselines/`.
- `scripts/catch-suite.js`, the runner and the gate. It runs cases through `scripts/e2e.js` from a plugin copy.
- `pr-check` runs the gate when guarded paths change. It skips a gate whose guarded files passed before.
- `npm run catch:weekly`.
- `scripts/gaps.js denials`.
- The quality rule and the floor test.

**Baseline**, in the real harness:
- 15 of 18 verification cases at 10/10.
- `catch-stale-ac` at 7/10: the orchestrator recorded a verdict itself, without a verifier.
- `catch-assert-after-wrong-step-twin` at 8/10: a verifier returned two JSON blocks, so correct work was recorded UNCLEAR.
- Both review bug cases at 5/5.
- The two review twins are **parked** (tag `catch-review-pending`). See step 1.

**Phase 1 contents:**
- `task_id` in verifier and refuter returns.
- `.sir/runs/verdicts.jsonl`, written by the stop hook.
- `sir verify record` folds catches that were repaired before recording, and refuses a verdict no logged verifier return backs (and a full-path PASS no logged refuter return backs).
- Exactly one JSON block per agent return.
- The fixes for both baseline weaknesses above.

**Spend so far:** about $124 of the approved $100–150 calibration budget before Phases 0–2 shipped, then about $54 of `pr-check` runs to ship Phases 0, 1 and B1+B2 (Phase 0 $19; Phase 1 $18 over four runs; B1+B2 $18), plus this PR's run. The owner approved going over the cap for them.

## Next steps, in order

1. **Finish Phase 0 (`feat/catch-suite`).**
   - Optionally fix the parked review twins first (about $19), or leave that for a follow-up PR (recommended):
     - switch each twin's grader to an LLM judge asking one question: "does any upheld finding claim that booking a fill re-confirms a position recovery left unconfirmed?" (an `llm` grader; see `evals/*/graders/*.md` for the format);
     - close the twins' real gaps: the code twin's tests for a new position booked during recovery and for fees; the plan twin's plan saying how `booking.js` changes;
     - baseline at 5 runs, then retag `catch-review`.
   - Run `npm run pr-check` (about $25–35: the branch touches every guarded path), then open the PR. **The owner reviews and merges it.**
2. **Phase 1 (`feat/record-rounds`).**
   - Rebase onto `main` once Phase 0 is in.
   - Add a CHANGELOG entry if needed.
   - Run `pr-check`. Its gate run should lift `catch-stale-ac` and the assert twin.
   - Open the PR and merge it.
3. **Phase 2: friction that touches no verdict.**
   - **B1, the gate parser:** resolve `NAME=<literal path>` set earlier in the same command. It fails closed on reassignment, subshells, loops, `$(...)`, globs and unset variables. Tests come from the replayed denials. It needs `/security-review` and an adversarial agent before merge, and **the owner merges it**.
   - **B2:** verifiers, refuters and review specialists mutate code only in a copy in `$TMPDIR`. A lint check covers their instructions. It ships with B1, because B1 is what makes the copy work.
   - **The `PATH`/venv bug:** `lib/checks.js` runs checks with the inherited env, so a project's `.venv/bin` tools aren't found. That's a failing test first.
   - **A lint against `cd … &&`** in agent and worktree guidance (`agents/implementer.md:11`).
   - **`sir task begin` and `sir task finish`:** the same steps in the same order, stop on the first failure, safe to re-run. About −8%.
   - Leave alone: correct destructive denials (`git checkout --`, `reset --hard`, `update-ref -d`), `ci_local`, and `set-gate` (those two are project A's own scripts).
   - **Status:** all of Phase 2 is built. B1+B2 are merged (#48); the rest is `feat/phase2-friction`.
   - **Follow-ups the B1 reviews found, all on `main` before B1 (not caused by it):**
     - a command word taken from a variable is never judged (`E=rm; $E -rf /x` is allowed);
     - the gate assumes a `cd` succeeded (`cd /nope; rm -rf src` is judged in `/nope`);
     - in bash 5.3, `compgen -V` assigns a variable (now treated as a setter, but untested without bash 5.3).
     The first two belong in `GAPS.md` at step 4's `/gaps` run.
   - **Flaky:** `test/ship-ready.test.js` "--wait: a PR with no checks keeps polling…" failed once under load (a parallel `pr-check`) and passed 3/3 alone.
4. **Release 5.4.0.** Released 2026-11-08. **project B is dropped** (the owner works only on project A from now on), so the rollout and the comparison are project A's alone.
   - Roll it out to project A. Done 2026-11-09 (5.1.0 → 5.4.0; project A is on this machine after all), then 5.4.1.
   - **5.6.0** (2026-11-09): G28 v1, the code graph (`sir graph`, `graph.enabled`), and `sir verify mutant`, one mutated copy and check per command for verifiers and refuters; the catch suite compares with `origin/main`. Project A's next round measures 5.5.0 and 5.6.0 together, with `graph.enabled` and `do.quick` as switches.
   - **5.5.0** (2026-11-09, PR #56): G6, the small-change path (a local, short task skips the surveyor in an interactive `/sir:do`; verification unchanged) and a fresh-session notice. Project A's small tasks cost $1.43–2.81 on 5.4.1; its tracking file shows whether 5.5.0 lowers that.
   - **5.4.1** (2026-11-09, PR #52): G23 and G24 fixed, and verifier and refuter returns are logged when they are handed back. 5.4.0's stop-time logging lost 7 of 10 returns in a `pr-check` run, so project A's catch counts are only trustworthy from 5.4.1. The pre-5.4.0 baseline: 74 tasks, about $6.60 a task, 353 verdicts (0 non-PASS), 70 denials (37 already allowed by today's gate, 19 unresolved-variable), 12.1 main-session sir CLI calls a task. Project A tracks each task in `work/sir-upgrade-tracking.md`.
   - Compare project A's next phase on four numbers: cost per task, catches recorded, denials by root cause (`node scripts/gaps.js denials --repos ../project-a`), and CLI calls per task. That too runs on the other machine, where project A's `.sir/runs/` is.
   - Then run `/gaps` to recalibrate `GAPS.md`. The owner asked for this. Add these new gaps: main-session cost; the eval sandbox breaking git; self-judged verdicts, now fixed.
5. **G2 bench** (ask the owner for the cost first; now estimated at $30–50 plus a $1 pilot).
   - **Prepared 2026-11-09:** cases `orders`, `ledger` (seen) and `toolkit` (held-out) in `bench/`, and the runs, scoring and decision rule in `bench/PROTOCOL.md`. A plain-only pilot runs first; if plain aces every case, the sir arm is not run.
   - Turn the catch pairs into implementation briefs. Plain Claude and sir each build the feature, and the hidden oracles score it.
   - Use fresh runs only, with a held-out split.
   - **Outcomes, decided in advance:**
     - sir better: continue;
     - no difference: sir's claim narrows to records, safety and hands-off throughput, small supervised changes go to plain Claude Code, and the ceremony cuts become urgent;
     - plain better: stop and investigate.
6. **Ceremony cuts**, each gated by the catch suite, the live cases and the G2 bench:
   - **a small-change path** (G6): `task add → do → ship`, with no feature spec, no plan doc, and no surveyor when the change is local, but **full verification**; done 2026-11-09 for interactive `/sir:do` (`lib/quick.js`), with a fresh-session advisory; build mode still surveys;
   - **a fresh context per task** (simulated −21%), with phase review kept as the backstop for bugs that span tasks;
   - **leaner subagent traffic** (−8%).
7. **G7, a behavioural verifier** that drives the running app against each requirement. This is the lever toward near-perfect.
8. **Upkeep:**
   - G17: schedule `npm run catch:weekly`.
   - G1: audit a sample of real project A tasks against acceptance tests the build never saw.

## Rules for whoever continues

- **Branches, not `main`.** `npm run pr-check` before every PR. Only the owner waives it (`node scripts/pr-gate.js waive`).
- **Owner merges:** Phase 0, B1+B2, and any change to a destructive gate rule. **Ask the owner before any paid bench.**
- **Never edit a case, grader or threshold to make a run pass.** A twin may be fixed only when review or verification shows it isn't correct work, and must then be re-baselined, with the reason in the commit.
- **Run evals through `scripts/e2e.js`, or `node scripts/catch-suite.js run …`, never `claude plugin eval` on macOS.** Its sandbox can't run git (the xcrun shim), so sir's review and change sizing see an empty repo there.
- **Other repos (project A, project B):** read only `.sir/runs/` and `work/`, and transcripts only to measure context. Put only aggregate numbers in sir, never excerpts or their code.
- **Attribution:** commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; PR bodies end with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- **Local state doesn't travel.** `.sir/runs/` (the gate's drift history and pass hashes) and `evals/results/` are gitignored, so on a new machine the first gated `pr-check` runs in full.
