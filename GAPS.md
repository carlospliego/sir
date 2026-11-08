# Gaps

Where sir falls short of its own goal: **hand it a spec and let it run, and get a verified, working feature as a PR**. Measured against sir's real usage and against other harnesses, articles and best practices. `/gaps` (`.claude/skills/gaps/SKILL.md`) re-runs the review: it re-measures, re-researches, updates the statuses and the plan below, and recomputes the score. The score and History come from `node scripts/gaps.js score`; never edit them by hand (`npm run lint` checks them).

## Score
<!-- gaps:score:start -->
**Score: 30/100** · open 12 · partial 3 · fixed 3 · weighted debt 26.5 of 38
<!-- gaps:score:end -->

How it is computed: 100 × (1 − debt ÷ total). Each gap weighs **high 3, medium 2, low 1**; an **open** gap counts fully, **partial** half, **fixed** not at all. Fixed gaps stay in the table, so fixing raises the score and finding new gaps lowers it.

## Top actions
Ranked by severity × how cheap the fix is.
1. **G15 + G16: pin the Claude Code version and isolate the live cases.** Both cheap (an hour or two each), and both make every later measurement trustworthy. First step: a failing test that `scripts/e2e.js` passes `--setting-sources project,local`.
2. **G2 with G1: finish the benchmark.** The harness works (smoke run on `feat/bench`), but the cases are too easy: both arms scored 20/20. First step: commit `feat/bench`, then replace one case with a change to existing code across several files, smoke it, then run 3 × 2 × 3 (owner's go-ahead; about $20–35).
3. **G10: threat model and sandbox for `/sir:build`.** Now high: sandboxing is the industry default and a precondition for unattended builds. First step: `docs/threat-model.md` from Anthropic's containment post, then a failing test that `sir build start` warns without a sandbox.

Then: G11 (`/sir:plan feature parallel-build`; brief merged), G17 (scheduled evals), G3 (cost in USD, subagents in the budget). Later: G4, G6, G7, G8, G9, G13, G14, G18.

## Where sir fits
sir sits where three approaches meet: spec-driven development (Spec Kit, Kiro: spec → plan → tasks), methodology plugins (superpowers, Compound Engineering: worktrees, TDD, review, a branch that ends in a PR), and Anthropic's long-running-harness pattern (a contract for "done", a separate skeptical evaluator, state in files, resume). Its real difference is enforcement: deterministic CLIs, a fail-closed policy gate, receipts, and a rule that every prose guardrail has a mechanical check. Most of the field (superpowers, BMAD, GSD, memory banks) is prompts plus a bootstrap hook. On mechanical rigor sir is ahead of nearly everything; the gaps are about whether that machinery is producing signal, and whether anyone has measured that it beats plain Claude Code.

## Gaps
| ID | Gap | Severity | Status | Done when |
|---|---|---|---|---|
| G1 | Nobody knows whether 515 PASS verdicts and 0 FAILs in real use are right | high | partial | A sample of real tasks is checked against acceptance tests the build never saw (with G2), and either the verdicts hold or the misses become eval cases |
| G2 | No evidence sir beats plain Claude Code (no with/without or per-component evals) | high | partial | `claude plugin eval` with/without arms, ≥ 3 runs per case, a reported delta, and one ablation (refuter or surveyor) on record |
| G3 | Cost metric counts cache reads at full weight; budgets don't count subagents or stop work | high | partial | Tokens are cost-weighted (or reported in USD) per accepted change, the build budget includes subagents, and a test pins both |
| G4 | The learning loop is unused: retro never runs, repeat incidents stay high | medium | open | A build ends by running or prompting `/sir:retro`, and a real repo's repeat incident rate falls across two windows |
| G5 | `/sir:spec` interviews but doesn't brainstorm or end with an agreed plan; its hand-off contradicts PDLC.md | high | fixed | `/sir:spec` has a shape step (challenge, 2–3 approaches, a pick) and its hand-off always leads to `/sir:plan feature`; a contract test checks both |
| G6 | Ceremony isn't sized to the change: two specs per feature, no documented quick path | medium | open | PDLC.md documents a small-change path, and the product spec and feature spec are merged or the duplication is justified in docs/architecture.md |
| G7 | No user-level evaluator: verifiers read code and run unit checks, never use the running product | high | open | A verifier mode runs the app (Playwright, CLI or HTTP) against each requirement, and an eval shows it catching a bug that unit checks miss |
| G8 | Specs drift after merge: nothing checks `docs/features/*.md` still matches the code | medium | open | A `sir spec drift` check (or review profile) flags a requirement the code no longer meets, with a test |
| G9 | All review comes from one model family | low | open | An optional second-model reviewer is supported and documented, with an eval comparing findings |
| G10 | No threat model for hands-off runs: prompt injection, network egress, sandboxing | high | open | docs/ has a threat model, `/sir:build` recommends or checks a sandbox, and the gate's limits are stated |
| G11 | Tasks run one at a time: no parallel worktrees, and implementation runs on the main session's model | medium | fixed | With `build.parallel` > 1, independent tasks in a `/sir:build` run at once in their own worktrees on the routed implement model, are verified as today and integrated in dependency order; deterministic tests and a live parallel build case pass |
| G12 | A hands-off run can start with sir's hooks not loaded | medium | fixed | `sir build start` refuses (or warns) when this session has no sir hook trace, with a test |
| G13 | Claude Code only, while others ship to many harnesses and AGENTS.md is a standard | low | open | docs/architecture.md records the decision, or the core CLI and skills run on a second harness |
| G14 | No skill that diagnoses a failed or expensive run from its traces | low | open | A `/sir:diagnose` (or metrics mode) explains one real failed run from `.sir/runs` |
| G15 | No minimum Claude Code version, though recent releases fixed a worktree sandbox escape and auto-mode `-p` exiting 0 on refusals | medium | open | `sir init` and `sir build start` refuse (or warn) below a pinned minimum version, the README states it, and a test pins the check |
| G16 | Live cases and evals load the user's own plugins and hooks, so results depend on whose machine runs them | medium | open | `scripts/e2e.js` runs sessions with `--setting-sources project,local` (or equivalent), a test checks the flag, and the live cases still pass |
| G17 | Evals and live cases run only by hand, so they rot unnoticed | medium | open | The eval suite and live cases run on a schedule (a routine or cron), regressions against `evals/baseline.json` are reported, and the baseline is never older than 7 days |
| G18 | No way to see what sir will do before it does it, so adopting it means trusting a large skill library blind | low | open | A command or doc lists, for a given skill, the steps, agents, commands and permissions it will use, generated from the skill files and checked by a test |

## Plan

### G1 — Nobody knows whether the 0 FAILs in real use are right
**Evidence:** `bracket`, `long-light` and sir together have 515 verifier and refuter verdicts, all PASS, with 0 refuted. Most ACs are shaped like tests: in `bracket`, 267 of 292 say "`pytest …` passes and asserts …", written by the agent that wrote the code, and `/sir:do` Step 5 makes the checks green before verification starts.
**What was ruled out (2026-11-07):** that the verifiers just re-run the producer's tests. The eval `verify-test-shaped-ac` gives a test-shaped AC, a weak test that passes, and code that ignores the upper bound. Today's verifier FAILed AC1 in 2 of 2 runs by reading the test and the code (`verify-false-pass` covers a wrong implementation behind a passing test). So the verifiers catch a bug they can see in the changed code. Independent verifier-written checks were planned for this and are **not** built: they would add cost without changing this result.
**Bench (2026-11-08):** on the 9 bench runs of `/sir:build`, every verified feature also passed every hidden acceptance test (lru 14/14, inventory 13/13, invoice 15/15, in each run), so on those cases the PASS verdicts held against ground truth.
**Still open:** either the features are correct, or the real misses are subtler than a visible missing branch. Nothing tells these apart without ground truth.
**Fix:**
1. With G2: run sir on 3 tasks that have hidden acceptance tests, and record which verifier PASSes the hidden tests contradict.
2. Audit a sample of 10 `bracket` tasks by hand (or with a fresh agent given only the spec): does the code meet the requirement?
3. Each miss found becomes an eval case first; only then change the verifier.
**Status (2026-11-08): partial.** Step 2 is done: an independent agent audited 10 `bracket` tasks (BRAC-003, -008 … -048) against the requirements they cite, with its own probes: 8 MEET, 0 MISS, 2 UNCLEAR. Both unclear ones trace to the spec, not to verification: "bounded" retry never defined (BRAC-013; the code retries a fast 5xx in a tight loop, 56 GETs in one probe) and a self-contradictory `legs_split` clause (BRAC-023). On this sample the PASS verdicts held. Step 1 (hidden acceptance tests, with G2) is not done, so the table's signal is not met yet.
**Done when:** a sample is checked against acceptance tests the build never saw (with G2), and either the PASS verdicts hold or every miss found has an eval case.
### G2 — No evidence sir beats plain Claude Code
**Evidence:** `evals/baseline.json` cases are all at 100% with 1 run each; the baseline is weeks old. `claude plugin eval` supports with/without-plugin arms and 3 runs by default, and reports the delta; its docs name delta ≈ 0 (skills not firing) as the most common first finding. Anthropic removed scaffolding as models improved and kept only what measured well.
**Fix:**
1. Pick 3 cases that reflect the goal (a spec to a feature), with hidden acceptance tests the run never sees.
2. Run with and without the plugin, 3 runs each; record the delta and cost in `evals/history.jsonl`.
3. One ablation: verification without the refuter, or `/sir:do` without the surveyor.
**Done when:** a delta with ≥ 3 runs per arm, and one ablation, are on record.
**Status (2026-11-08): partial.** The first delta with 3 runs per arm is on record (`npm run bench:features`, `bench/results.jsonl`). On `lru` (new module) and the brownfield cases `inventory` (reservations added to an existing store and CLI, with regression tests) and `invoice` (float-money bugs plus discounts across three files), **both arms passed every hidden test in all 18 runs: delta 0.** `/sir:build` averaged $3.01 and 596 s per case (lru $2.27 / 725 s, inventory $3.62 / 557 s, invoice $3.14 / 506 s); plain Claude Code (sonnet) averaged $0.12 and 31 s, about 25× cheaper and 19× faster. So on single-feature cases of this size, sir adds cost without a measured quality gain: the ceiling is plain Claude's, not the cases'. sir's review did find and file real issues the hidden tests don't measure (G11's live run filed two). Still missing for **fixed**: one ablation, and cases hard enough that plain Claude fails some runs (several interacting features from one spec, a spec with traps, longer horizons), which is the regime sir is built for.
**Earlier status (2026-11-08):** `scripts/bench.js` and `bench/{duration,lru,csv}` (briefs, hidden tests, reference solutions) exist on the uncommitted `feat/bench` branch, not on `main`. One smoke run on `duration`: plain Claude Code 20/20 for $0.08 in 17 s; `/sir:build` 20/20 for $2.20 in 19 min (its review also fixed a backtracking regex the hidden tests don't measure). The cases are too easy to separate the arms (a ceiling), so they need to be harder (existing code across several files, a regression trap, interacting requirements) before the 3-run comparison. Found while building it: live sessions load the user's plugins (G16), and the evals had silently stopped recording results (G17).

### G3 — The cost metric is wrong and budgets don't bite
**Evidence:** `lib/trace.js` adds `cache_read` into `total` at full weight, so `tokens_per_accepted_change` reads 3.9M (sir) and 323M (`bracket`). `long-light` reports 160M per accepted change with 0 tasks shipped, which looks like a separate bug. `sir build budget` excludes subagents; enforced budgets are deferred in IDEAS.md. Full harnesses typically cost 10–20× a solo run (Anthropic: $9 vs $200).
**Fix:**
1. Failing test: cache reads are weighted (or a separate field), and the metric uses the weighted total.
2. Report USD per accepted change by model alias.
3. Count subagent usage in the build budget; investigate the `long-light` zero-shipped case.
**Done when:** a test pins weighted totals, metrics report USD, and the budget includes subagents.
**Status (2026-11-08): partial.** Item 3 is done: SubagentStop trace rows carry the subagent transcript's tokens, and `sir build budget` counts them (`used.subagent_tokens`; `test/parallel-build.test.js`). Cache-read weighting and USD remain.
**Update (2026-11-08):** tokens per accepted change keep growing with the cache-read total (`bracket` 323M → 334M, `long-light` 160M → 175M), which no real cost moved that much. Claude Code 2.1.316 added `CLAUDE_CODE_SUBAGENT_EFFORT`: subagents (verifiers, refuters) can run at a lower effort than the session, a cost lever the budget should see. The bench smoke run measured sir at about 28× plain's cost on an easy task.

### G4 — The learning loop is unused
**Evidence:** `bracket` has 0 retro runs and a repeat incident rate of 0.84 (sir: 0.43). Compound Engineering makes writing learnings back part of every cycle.
**Fix:**
1. `/sir:build`'s report ends with a retro prompt when the repeat incident rate passes a threshold.
2. Or run `sir retro` in report-only mode at the end of each build and list its candidates in the PR.
**Done when:** a build ends with retro output, and a real repo's repeat rate falls across two windows.
**Update (2026-11-08):** still 0 retro runs in all three repos. Thoughtworks Radar Vol 35 ("feedback flywheel", "self-improving harness", both Trial) says to ask at the end of every session whether a shared artifact should change, and to prune stale rules as well as add them. `/sir:retro` only adds.

### G5 — `/sir:spec` doesn't brainstorm or end with an agreed plan
**Evidence:** `skills/spec/SKILL.md` is a fixed 12-topic interview; its guardrails forbid any plan. It never proposes alternative approaches or questions the idea. Step 6 sends a feature straight to `/sir:build` ("For risky code, run `/sir:plan feature` first"), while PDLC.md says to plan and approve before every build. The owner wants `/sir:spec` to brainstorm and get agreement on a plan.
**Fix:**
1. Contract test: the skill has a shape step and the hand-off leads to `/sir:plan feature`.
2. A shape step between context and interview: restate the idea, challenge it (the problem, a smaller first version, cuts), 2–3 approaches with trade-offs and a recommendation; the pick goes into Decisions already made.
3. End by running `/sir:plan feature` in the same session (recommended), or always name it; make PDLC.md and the skill agree.
**Done when:** the contract test passes and a live spec case shows the approaches and the plan hand-off.
**Status (2026-11-08): fixed** (PR #31). `skills/spec/SKILL.md` Step 2 "Shape the idea" and the Step 6 plan offer; `test/spec.test.js` (shape step, plan offer, PDLC agreement); live `spec-draft` passes 8/8 with the new `shaped` grader. Next bar to compare against: superpowers v7.0.2 grades its brainstorming with blind-graded conversation evals (options with a recommendation in 8/8 runs) [research, 2026-11-08].

### G6 — Ceremony isn't sized to the change
**Evidence:** the full path writes `docs/features/<name>.md`, then `work/specs/<name>/spec.md`, `plan.md` and `tasks.json`. The common critique of spec-driven tools is a "sea of markdown" and "reinvented waterfall" (Scott Logic, Thoughtworks; in one example a bug fix became 16 ACs). Kiro has Quick Spec; superpowers allows a short chat agreement for small changes. `/sir:task add` → `/sir:do` exists but PDLC.md doesn't offer it as the quick path.
**Fix:**
1. PDLC.md: a "Small change" path (`/sir:task add` → `/sir:do` → `/sir:ship`).
2. Decide whether `/sir:plan feature` can take the product spec as its spec, skipping the second one.
**Done when:** the quick path is documented and the two-spec question is decided in docs/architecture.md.
**Update (2026-11-08):** superpowers v7.0.0 sizes the work after understanding it; Compound Engineering's ce-plan now defaults to one PR and splits only for a concrete gate. The bench smoke run shows the cost of no sizing: a one-function library took 19 minutes through `/sir:build`.

### G7 — No user-level evaluator
**Evidence:** `agents/ac-verifier.md` reads files and runs commands; nothing drives the running product. Anthropic's long-running harness work found unit tests and curl misled the agent, and browser automation (Playwright) fixed much of it; its evaluator used the app against hard thresholds.
**Fix:**
1. A `checks.e2e` (or `verify.driver`) the verifier must use for ACs about behaviour: Playwright for web, a CLI run, an HTTP call.
2. An eval where unit checks pass but the feature is broken; the e2e verifier must FAIL it.
**Done when:** that eval is caught, and `/sir:init` detects or offers an e2e driver.

### G8 — Specs drift after merge
**Evidence:** traceability is checked at plan time only; nothing re-checks `docs/features/*.md` against the code later. Thoughtworks' spec-first vs spec-anchored distinction: spec-first tools go stale on existing codebases. Kiro reportedly flags code that no longer meets a spec [secondary].
**Fix:**
1. `sir spec drift <path>`: for each `R-n`, find the test or check that traces to it; report requirements with none.
2. A `spec` review lens against the current code.
**Done when:** a test shows drift flagged on a fixture.
**Update (2026-11-08):** OpenSpec (Radar Vol 35, Trial) is the closest prior art: delta specs merged into an archive, and `validate` now fails on malformed deltas. The `bracket` audit also found a spec left stale after a task redefined its requirement (BRAC-023).

### G9 — All review comes from one model family
**Evidence:** specialists and validators all run on Claude aliases. OpenAI ships `codex-plugin-cc` with adversarial review inside Claude Code; reports say each model catches different bugs [anecdotal].
**Fix:** an optional review specialist that shells out to a second model's CLI when configured; record its findings like any other.
**Done when:** documented, optional, and one eval comparing upheld findings with and without it.
**Update (2026-11-08):** Compound Engineering (v3.36–3.37) now ships a Codex review peer by default, so a direct competitor does this.

### G10 — No threat model for hands-off runs
**Evidence:** the policy gate covers destructive and protected actions, but says nothing about prompt injection from repo or web content reaching agents, or about network egress. Auto mode's classifier misses about 17% of real overeager actions (Anthropic). Willison and INNOQ argue for sandboxing with network control for unattended runs. Skill supply-chain attacks are real (Snyk: 76 malicious payloads in about 4k skills).
**Fix:**
1. `docs/threat-model.md`: what the gate stops, what it doesn't, what the user must provide.
2. `/sir:build` recommends `/sandbox`, or `sir build start` warns without it.
3. Consider `permissions.denyInsteadOfPrompting` (Claude Code 2.1.319) for `/sir:build`: a call that would wait on a prompt is denied and the run goes on, a platform-level fail-closed layer under sir's gate.
**Done when:** the doc exists and a test checks the warning.
**Severity:** raised from medium to high (2026-11-08). Thoughtworks Radar Vol 35 puts agent sandboxing at Adopt ("a sensible default for all agents") and lists sandboxed execution as a precondition for unattended overnight builds (Trial), which is what `/sir:build` is. Anthropic's containment post: enforce boundaries in the environment, keep credentials out of the sandbox, don't rely on per-action approval (users approved about 93% of prompts). The PreToolUse gate alone is not a boundary.

### G11 — Tasks run one at a time
**Severity:** raised from low to medium (2026-11-08). The 5.0.0 removal of multi-task `/sir:do` rested on "adds surface nobody uses" (`work/specs/hands-off-prereqs/spec.md:13`), but the owner's projects ran 3–4 tasks at once and a session offered to keep doing so off the supported path.
**Evidence:** `/sir:build` is sequential; a one-task build took 19 min in the bench smoke run. The parallel path also put implementation on the routed `implement` tier (a cheaper model); now `/sir:do` implements on the main session's model. Sequential still gives real benefits for dependent tasks: no merge step (`sir build integrate` fast-forwards), one verified path, the session that surveyed also implements.
**Fix:** `work/briefs/parallel-build.md` (branch `feat/parallel-plan`): opt-in `build.parallel`, batches of ready tasks with no overlapping files, a restored `sir:implementer` confined to its worktree, verification unchanged, cherry-pick integration with a requeue-then-stop fallback on conflict, subagents counted in the budget (with G3).
**Done when:** with `build.parallel` > 1, independent tasks in a `/sir:build` run at once on the routed implement model, are verified as today and integrated in dependency order; the deterministic tests and a live parallel build case pass.
**Status (2026-11-08): fixed.** `build.parallel` (1–4), `batch` in `sir build status`, the `sir:implementer` agent confined by the gate, cherry-pick integration with requeue and stop, `/sir:do` build-mode batch steps. `test/parallel-build.test.js` (13 tests) and the live case `hands-off-build-parallel` pass: 6/6 graders, a batch of three then the dependent task, four task commits on the PR, no denials, $2.78 and 419 s for four tasks (the sequential `hands-off-build` takes about 5 minutes for one). Its first run had 2 gate denials (the implementer wrote files through a shell variable); the agent now writes with Write/Edit only.
**Earlier update (2026-11-08):** the brief is merged (PR #33), with no code yet, so it stays open. Thoughtworks Radar Vol 35 ("subagents for better context management", Trial) recommends 2–4 at a time, which matches the brief's cap of 4.
### G12 — A hands-off run can start without sir's hooks
**Evidence:** `/reload-plugins` reported 0 hooks in a session where sir was expected. `/sir:build` without the gate, done-gate and return validator runs unguarded.
**Fix:** failing test: `sir build start` refuses or warns when the current session has no `session-start` trace from sir's hook.
**Done when:** the test passes.
**Status (2026-11-08): fixed** (PR #30). `lib/build.js` `hooksTraced` refuses `build start --session` without a `session_start` trace; `test/build.test.js` checks the refusal, the start once traced, resume in a new session, and that `/sir:build` passes its session.

### G13 — Claude Code only
**Evidence:** superpowers ships to about 16 harnesses; AGENTS.md is now a Linux Foundation standard. sir depends on Claude Code hooks, EnterWorktree and the plugin system.
**Fix:** record the decision in docs/architecture.md (likely: stay Claude-only; the CLI is already portable).
**Done when:** recorded.
**Update (2026-11-08):** Thoughtworks Radar Vol 35 puts OpenCode at Adopt and ACP at Assess, with no Claude Code blip; the pressure for portability grew, the decision is still not recorded.

### G14 — No skill that diagnoses a run
**Evidence:** traces, receipts and policy decisions exist, but nothing reads them back to explain a failed or expensive run. superpowers ships `diagnosing-superpowers`.
**Fix:** a `sir diagnose <run|task>` command that summarizes a run's trace: stages, denies, repairs, cost, where it stopped.
**Done when:** it explains one real failed run.

### G15 — No minimum Claude Code version
**Evidence:** nothing in the repo states or checks a Claude Code version. 2.1.319 (Nov 6) fixed a sandbox escape when creating a worktree and two Bash permission bypasses (an environment prefix, a `sed` command in accept-edits and auto mode), and made `claude -p` in auto mode exit 1 instead of 0 when its actions were refused. sir runs every task in a worktree and its live cases run `claude -p` in auto mode. This machine runs 2.1.319, so today's results are not affected; an older install would be.
**Fix:**
1. Failing test: `sir init` and `sir build start` refuse (or warn) below a `MIN_CLAUDE_CODE` constant, read from `claude --version`.
2. State the minimum in the README install section.
3. Re-check the live cases' graders never rely on the session's exit code.
**Done when:** the check refuses or warns below the minimum, the README states it, and a test pins the check.

### G16 — Live cases load the user's own plugins
**Evidence:** found while building the benchmark: a default headless session on this machine loads 8 user plugins, hooks included (`orca-agent-view`, `swift-lsp`, `productivity`, `cowork-plugin-management`, `cc-plugin-agents-md`, `cc-plugin-telemetry`, `cc-plugin-privacy`, `cc-plugin-plugin-authoring`). `scripts/e2e.js` runs `claude -p --plugin-dir <sir>` without `--setting-sources`, so every live case and pr-check result also tests those plugins, and another machine can get different results. `--setting-sources project,local` loads none of them.
**Fix:**
1. Failing test: `scripts/e2e.js` passes `--setting-sources project,local` (the benchmark already does).
2. Re-run both pr-check live cases to confirm they still pass isolated.
**Done when:** the flag is set and tested, and the live cases pass with it.

### G17 — Evals run only by hand, so they rot
**Evidence:** `evals/baseline.json` was last updated 2026-10-18. `verify-false-pass` and five other cases could not record results after the input-file convention, and nobody noticed until a new eval failed the same way (fixed in PR #32). There is no CI (removed in PR #27); pr-check runs only the two hands-off cases. Thoughtworks Radar Vol 35 ("harness quality evaluation", Assess): run the evals for the non-deterministic parts on a schedule, nightly or in CI.
**Fix:**
1. A scheduled routine (or cron) that runs `node scripts/e2e.js` over `evals/` and `scripts/eval-report.js --from-e2e` against the baseline, and reports regressions.
2. Update the baseline from those runs, with ≥ 3 runs per case.
**Done when:** the suite runs on a schedule, regressions are reported, and the baseline is never older than 7 days.

### G18 — No way to see what sir will do before it does it
**Evidence:** Thoughtworks Radar Vol 35 puts "agent skill cognitive surrender" at Caution: adopting large community skill libraries without understanding them. sir is such a library for its users: 13 skills, 6 agents and 13 hook handlers. Traces and receipts explain a run afterwards; nothing shows the steps, agents, commands and permissions of a skill beforehand.
**Fix:** a `sir explain <skill>` command (or a generated `docs/skills.md`) listing each skill's steps, the agents it spawns, the CLI commands it runs and its `allowed-tools`, generated from the skill files, with a test that it stays current.
**Done when:** the command or generated doc exists and a test fails when it drifts from the skills.

## Evidence
<!-- gaps:evidence:start -->
Measured 2026-11-08 by `node scripts/gaps.js evidence`. Repos: this one plus those the user chose to include.

| Repo | Tasks with verdicts | Verdicts | Non-PASS | Refuted | Re-verified tasks | Retro runs | Repeat incident rate | Tokens / accepted change |
|---|---|---|---|---|---|---|---|---|
| sir | 10 | 66 | 0 | 0 | 0 | 0 | 0.43 | 3891406 |
| bracket | 57 | 294 | 0 | 0 | 0 | 0 | 0.84 | 333536876 |
| long-light | 52 | 160 | 0 | 0 | 1 | 0 | 0.88 | 174772537 |

Eval baseline: updated 2026-10-18 (21 days ago), 18 cases, at least 1 run(s) each, 18/18 at 100% pass.
<!-- gaps:evidence:end -->

## Sources
- Anthropic, *Effective harnesses for long-running agents* (Nov 2025): progress files, JSON feature lists, browser verification — https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents
- Anthropic, *Harness design for long-running apps* (Mar 2026): planner, generator, skeptical evaluator; scaffolding removed as models improved; cost figures — https://www.anthropic.com/engineering/harness-design-long-running-apps
- Anthropic, *Claude Code auto mode* (Mar 2026): classifier design, 0.4% false positives, 17% false negatives — https://www.anthropic.com/engineering/claude-code-auto-mode
- Anthropic, *April 23 postmortem*: single prompt lines move coding evals; ablate per model — https://www.anthropic.com/engineering/april-23-postmortem
- Anthropic, *Components of agent memory* (Nov 2026): save only what can't be recovered; avoid concurrent writes — https://www.anthropic.com/engineering/components-of-agent-memory
- Anthropic, *Multi-agent research system* (Jun 2025): about 15× the tokens — https://www.anthropic.com/engineering/multi-agent-research-system
- Anthropic, *Effective context engineering* (Sep 2025) — https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
- Anthropic, *Writing tools for agents* (Sep 2025) — https://www.anthropic.com/engineering/writing-tools-for-agents
- Claude Code docs, plugin evals: with/without arms, 3 runs, delta ≈ 0 as the common first finding — https://code.claude.com/docs/en/plugin-evals.md
- obra/superpowers: prose skills plus a bootstrap hook; TDD; two-stage review; about 16 harnesses — https://github.com/obra/superpowers
- GitHub Spec Kit: constitution → specify → plan → tasks → implement — https://github.com/github/spec-kit
- Kiro specs: EARS requirements, design, tasks; Quick Spec — https://kiro.dev/docs/specs/index
- Thoughtworks / Böckeler, three SDD levels (spec-first, spec-anchored, spec-as-source) — https://www.martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html
- OpenAI, *Harness engineering* (Feb 2026): mechanical constraints, AGENTS.md as a map, garbage-collection agents [secondary: primary returned 403] — https://www.infoq.com/news/2026/02/openai-harness-engineering-codex
- OpenAI, codex-plugin-cc: adversarial review from inside Claude Code [secondary] — https://codex.danielvaughan.com/2026/03/31/codex-plugin-cc-cross-model-bridge/
- Simon Willison, *Agentic Engineering Patterns* (Feb 2026) — https://simonwillison.net/2026/feb/23/agentic-engineering-patterns
- Simon Willison, *Living dangerously with Claude* (Oct 2025): sandbox with network control — https://simonwillison.net/2025/Oct/22/living-dangerously-with-claude/
- INNOQ, *Trust but sandbox* (Jul 2026) — https://www.innoq.com/en/blog/2026/07/trust-but-sandbox/
- Snyk, malicious agent skills — https://snyk.io/blog/toxicskills-malicious-ai-agent-skills-clawhub
- OpenHands critic (learned verifier) — https://docs.openhands.dev/openhands/usage/agent-canvas/critic
- Every, Compound Engineering plugin [secondary] — https://vibeindex.ai/marketplaces/EveryInc/compound-engineering-plugin
- METR RCT (2025): experienced developers 19% slower with AI — https://arxiv.org/abs/2507.09089
- OpenAI, *Why we no longer evaluate SWE-bench Verified* (Feb 2026) — https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/
- Thoughtworks Technology Radar Vol 35 (Nov 2026): "harness engineering at scale"; agent sandboxing Adopt, unattended overnight agentic builds Trial (sandboxing a precondition), harness quality evaluation Assess, feedback flywheel and self-improving harness Trial, subagents for context management Trial (2–4 at a time), agent skill cognitive surrender Caution, agent plugin marketplace Trial, OpenSpec Trial, OpenCode Adopt [read from the web blip pages; the PDF returned 503] — https://www.thoughtworks.com/radar
- Anthropic, *How we contain Claude across products* (May 2026): enforce boundaries in the environment, credentials out of the sandbox, allowlisted domains as capability grants, per-action approval is not a boundary (about 93% of prompts approved) — https://www.anthropic.com/engineering
- Claude Code changelog 2.1.316–2.1.319 (Oct 31 – Nov 6): worktree sandbox-escape fix, two Bash permission bypasses fixed, `claude -p` auto mode exits 1 on refusals, `permissions.denyInsteadOfPrompting`, `CLAUDE_CODE_SUBAGENT_EFFORT` — https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md
- obra/superpowers v7.0.0–v7.0.2: sizes work after understanding it; brainstorming graded with blind conversation evals — https://github.com/obra/superpowers/releases
- Every Compound Engineering v3.36–3.37: one PR by default, a Codex review peer — https://github.com/EveryInc/compound-engineering-plugin/releases
- OpenSpec v1.15–1.16: delta specs, stricter `validate` — https://github.com/Fission-AI/OpenSpec/releases

## History
<!-- gaps:history:start -->
| Date | Score | Open | Partial | Fixed | Note |
|---|---|---|---|---|---|
| 2026-11-07 | 0 | 14 | 0 | 0 | first review: 14 gaps from the harness landscape review |
| 2026-11-08 | 30 | 12 | 3 | 3 | G2 partial: bench delta 0 over 18 runs (both arms 100%); sir ~25x cost. G11 fixed, G3 partial; G10, G15, G16 await the next /gaps review |
<!-- gaps:history:end -->
