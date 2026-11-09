# Gaps

Where sir falls short of its own goal: **hand it a spec and let it run, and get a verified, working feature as a PR**. Measured against sir's real usage and against other harnesses, articles and best practices. `/gaps` (`.claude/skills/gaps/SKILL.md`) re-runs the review: it re-measures, re-researches, updates the statuses and the plan below, and recomputes the score. The score and History come from `node scripts/gaps.js score`; never edit them by hand (`npm run lint` checks them).

## Score
<!-- gaps:score:start -->
**Score: 55/100** · open 9 · partial 2 · fixed 8 · weighted debt 18 of 40
<!-- gaps:score:end -->

How it is computed: 100 × (1 − debt ÷ total). Each gap weighs **high 3, medium 2, low 1**; an **open** gap counts fully, **partial** half, **fixed** not at all. Fixed gaps stay in the table, so fixing raises the score and finding new gaps lowers it.

## Top actions
Ranked by severity × how cheap the fix is.
1. **G17: schedule the evals and live cases.** Medium and cheap; the parallel path and the cost pricing are now only checked by hand or by pr-check's two live cases. First step: a scheduled routine that runs the eval suite and `hands-off-build-parallel`, and reports regressions against `evals/baseline.json`.
2. **G2 with G1: a case plain Claude fails, then the ablation.** Now measurable in USD per accepted change (G3). High; the most important open question is whether sir's cost buys anything. First step: build one case and run only the plain arm 3 times until it fails some runs (several interacting features with a trap, or a constrained context); then run sir against it, and sir with one independent critic instead of the per-AC fan-out.

3. **G6: size the ceremony to the change.** Medium, and the bench says it is where most of sir's cost and time go. First step: document the small-change path in PDLC.md and add a failing test that `/sir:build` on a one-task plan skips nothing mechanical but uses one verifier per task, not one per AC plus refuters.

Then: G7 (a verifier that drives the product). Later: G4, G8, G9, G13, G14, G18.

## Where sir fits
sir sits where three approaches meet: spec-driven development (Spec Kit, Kiro: spec → plan → tasks), methodology plugins (superpowers, Compound Engineering: worktrees, TDD, review, a branch that ends in a PR), and Anthropic's long-running-harness pattern (a contract for "done", a separate skeptical evaluator, state in files, resume). Its real difference is enforcement: deterministic CLIs, a fail-closed policy gate, receipts, and a rule that every prose guardrail has a mechanical check. Most of the field (superpowers, BMAD, GSD, memory banks) is prompts plus a bootstrap hook. On mechanical rigor sir is ahead of nearly everything; the gaps are about whether that machinery is producing signal. The first measurement (2026-11-08: 18 runs, both arms 100% on hidden tests, sir about 25× the cost) says that on single features of modest size it does not yet pay for itself. Outside studies find the same shape across harnesses (equal pass rates, up to 40× token spread), and that an independent critic helps at about 1.1–1.25× cost, so sir's case has to be made on harder work, at a lower cost per check.

## Gaps
| ID | Gap | Severity | Status | Done when |
|---|---|---|---|---|
| G1 | Nobody knows whether 515 PASS verdicts and 0 FAILs in real use are right | high | partial | A sample of real tasks is checked against acceptance tests the build never saw (with G2), and either the verdicts hold or the misses become eval cases |
| G2 | No evidence sir beats plain Claude Code (no with/without or per-component evals) | high | partial | `claude plugin eval` with/without arms, ≥ 3 runs per case, a reported delta, and one ablation (refuter or surveyor) on record |
| G3 | Cost metric counts cache reads at full weight; budgets don't count subagents or stop work | high | fixed | Tokens are cost-weighted (or reported in USD) per accepted change, the build budget includes subagents, and a test pins both |
| G4 | The learning loop is unused: retro never runs, repeat incidents stay high | medium | open | A build ends by running or prompting `/sir:retro`, and a real repo's repeat incident rate falls across two windows |
| G5 | `/sir:spec` interviews but doesn't brainstorm or end with an agreed plan; its hand-off contradicts PDLC.md | high | fixed | `/sir:spec` has a shape step (challenge, 2–3 approaches, a pick) and its hand-off always leads to `/sir:plan feature`; a contract test checks both |
| G6 | Ceremony isn't sized to the change: two specs per feature, no documented quick path | medium | open | PDLC.md documents a small-change path, and the product spec and feature spec are merged or the duplication is justified in docs/architecture.md |
| G7 | No user-level evaluator: verifiers read code and run unit checks, never use the running product | high | open | A verifier mode runs the app (Playwright, CLI or HTTP) against each requirement, and an eval shows it catching a bug that unit checks miss |
| G8 | Specs drift after merge: nothing checks `docs/features/*.md` still matches the code | medium | open | A `sir spec drift` check (or review profile) flags a requirement the code no longer meets, with a test |
| G9 | All review comes from one model family | low | open | An optional second-model reviewer is supported and documented, with an eval comparing findings |
| G10 | No threat model for hands-off runs: prompt injection, network egress, sandboxing | high | fixed | docs/ has a threat model, `/sir:build` recommends or checks a sandbox, and the gate's limits are stated |
| G11 | Tasks run one at a time: no parallel worktrees, and implementation runs on the main session's model | medium | fixed | With `build.parallel` > 1, independent tasks in a `/sir:build` run at once in their own worktrees on the routed implement model, are verified as today and integrated in dependency order; deterministic tests and a live parallel build case pass |
| G12 | A hands-off run can start with sir's hooks not loaded | medium | fixed | `sir build start` refuses (or warns) when this session has no sir hook trace, with a test |
| G13 | Claude Code only, while others ship to many harnesses and AGENTS.md is a standard | low | open | docs/architecture.md records the decision, or the core CLI and skills run on a second harness |
| G14 | No skill that diagnoses a failed or expensive run from its traces | low | open | A `/sir:diagnose` (or metrics mode) explains one real failed run from `.sir/runs` |
| G15 | No minimum Claude Code version, though recent releases fixed a worktree sandbox escape and auto-mode `-p` exiting 0 on refusals | medium | fixed | `sir init` and `sir build start` refuse (or warn) below a pinned minimum version, the README states it, and a test pins the check |
| G16 | Live cases and evals load the user's own plugins and hooks, so results depend on whose machine runs them | medium | fixed | `scripts/e2e.js` runs sessions with `--setting-sources project,local` (or equivalent), a test checks the flag, and the live cases still pass |
| G17 | Evals and live cases run only by hand, so they rot unnoticed | medium | open | The eval suite and live cases run on a schedule (a routine or cron), regressions against `evals/baseline.json` are reported, and the baseline is never older than 7 days |
| G18 | No way to see what sir will do before it does it, so adopting it means trusting a large skill library blind | low | open | A command or doc lists, for a given skill, the steps, agents, commands and permissions it will use, generated from the skill files and checked by a test |
| G19 | Two parallel-build guardrails are prose only: the done-gate across a batch, and an implementer writing only its own worktree | medium | fixed | Tests show the done-gate blocks a Stop while any task of the batch is mid-run, and the gate denies an implementer a write to another task's worktree |

## Plan

### G1 — Nobody knows whether the 0 FAILs in real use are right
**Evidence:** `bracket`, `long-light` and sir together have 515 verifier and refuter verdicts, all PASS, with 0 refuted. Most ACs are shaped like tests: in `bracket`, 267 of 292 say "`pytest …` passes and asserts …", written by the agent that wrote the code, and `/sir:do` Step 5 makes the checks green before verification starts.
**What was ruled out (2026-11-07):** that the verifiers just re-run the producer's tests. The eval `verify-test-shaped-ac` gives a test-shaped AC, a weak test that passes, and code that ignores the upper bound. Today's verifier FAILed AC1 in 2 of 2 runs by reading the test and the code (`verify-false-pass` covers a wrong implementation behind a passing test). So the verifiers catch a bug they can see in the changed code. Independent verifier-written checks were planned for this and are **not** built: they would add cost without changing this result.
**Bench (2026-11-08):** on the 9 bench runs of `/sir:build`, every verified feature also passed every hidden acceptance test (lru 14/14, inventory 13/13, invoice 15/15, in each run), so on those cases the PASS verdicts held against ground truth.
**Why it stays partial (2026-11-08, second run):** the bench checked verdicts against hidden tests, which is the table's signal in form, but plain Claude also passed every one of those cases, so they contained no miss for a verifier to catch. Holding verdicts on easy work says little about the catch rate. `bracket` grew to 70 tasks and 344 verdicts, still 0 non-PASS and 0 refuted.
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
**Update (2026-11-08, second run):** outside work matches the result and sharpens the next step. *The Scaffold Effect* (arXiv 2607.22585): across harnesses on the same models, pass rates differ 0–8 pp while tokens per solved task differ up to 40×, so it recommends ranking harnesses by pass rate under a token and latency budget; sir's 25× at equal pass rate is that pattern. *Rethinking Verification in Agent Harnesses* (arXiv 2610.34577): an independent critic adds +4 to +9.5 pp at 1.0–1.25× cost, extra critics or rounds up to 3.5 pp more. That makes the ablation concrete: sir's per-AC verifier + refuter fan-out against a single independent critic, on cases plain Claude fails. *Same Model, Different Harness* (arXiv 2608.26218): context management raised SWE-bench Verified fail-to-pass from 28% to 49% under a 20k window, so a constrained-context or long-horizon case is one way to get off the ceiling.
**Earlier status (2026-11-08):** `scripts/bench.js` and `bench/{duration,lru,csv}` (briefs, hidden tests, reference solutions) exist on the uncommitted `feat/bench` branch, not on `main`. One smoke run on `duration`: plain Claude Code 20/20 for $0.08 in 17 s; `/sir:build` 20/20 for $2.20 in 19 min (its review also fixed a backtracking regex the hidden tests don't measure). The cases are too easy to separate the arms (a ceiling), so they need to be harder (existing code across several files, a regression trap, interacting requirements) before the 3-run comparison. Found while building it: live sessions load the user's plugins (G16), and the evals had silently stopped recording results (G17).

### G3 — The cost metric is wrong and budgets don't bite
**Evidence:** `lib/trace.js` adds `cache_read` into `total` at full weight, so `tokens_per_accepted_change` reads 3.9M (sir) and 323M (`bracket`). `long-light` reports 160M per accepted change with 0 tasks shipped, which looks like a separate bug. `sir build budget` excludes subagents; enforced budgets are deferred in IDEAS.md. Full harnesses typically cost 10–20× a solo run (Anthropic: $9 vs $200).
**Fix:**
1. Failing test: cache reads are weighted (or a separate field), and the metric uses the weighted total.
2. Report USD per accepted change by model alias.
3. Count subagent usage in the build budget; investigate the `long-light` zero-shipped case.
**Done when:** a test pins weighted totals, metrics report USD, and the budget includes subagents.
**Status (2026-11-08): fixed.** Each message is priced in USD by its model tier, with cache reads and writes at their own rates (`lib/pricing.js`). The root cause of the huge per-change numbers was attribution, not only weighting: a receipt carried the whole lifetime of every session that touched the task, and now it charges the task's own window plus its own subagents (`lib/trace.js` `taskCost`). `sir metrics` reports `usd_per_accepted_change` from priced receipts only; `sir build budget` reports `used.usd` and stops at `build.budget.max_usd`; the /gaps Evidence column is now USD with the priced count. `test/cost.test.js` pins all of it. Existing receipts in real repos are unpriced, so their USD column reads "0 of N priced" until new tasks run; a real number needs a build after 5.3.0. Still worth doing: investigate `long-light`'s tokens with 0 tasks shipped.
**Earlier status (2026-11-08): partial.** Item 3 was done: SubagentStop trace rows carry the subagent transcript's tokens, and `sir build budget` counts them (`used.subagent_tokens`; `test/parallel-build.test.js`).
**Update (2026-11-08, second run):** `bracket` rose again, 334M → 398M tokens per accepted change, with no change in real cost that size. Outside reference points: an independent critic costs 1.0–1.25× a baseline run (arXiv 2610.34577), and *The Scaffold Effect* (arXiv 2607.22585) proposes tokens and latency per solved task as the reporting standard, which is what this metric should become. Counting subagents (5.2.0) makes any `build.budget.max_tokens` trip sooner while cache reads still count at full weight.
**Update (2026-11-08):** tokens per accepted change keep growing with the cache-read total (`bracket` 323M → 334M, `long-light` 160M → 175M), which no real cost moved that much. Claude Code 2.1.316 added `CLAUDE_CODE_SUBAGENT_EFFORT`: subagents (verifiers, refuters) can run at a lower effort than the session, a cost lever the budget should see. The bench smoke run measured sir at about 28× plain's cost on an easy task.

### G4 — The learning loop is unused
**Evidence:** `bracket` has 0 retro runs and a repeat incident rate of 0.84 (sir: 0.43). Compound Engineering makes writing learnings back part of every cycle.
**Fix:**
1. `/sir:build`'s report ends with a retro prompt when the repeat incident rate passes a threshold.
2. Or run `sir retro` in report-only mode at the end of each build and list its candidates in the PR.
**Done when:** a build ends with retro output, and a real repo's repeat rate falls across two windows.
**Update (2026-11-08):** still 0 retro runs in all three repos. Thoughtworks Radar Vol 35 ("feedback flywheel", "self-improving harness", both Trial) says to ask at the end of every session whether a shared artifact should change, and to prune stale rules as well as add them. `/sir:retro` only adds.
**Update (2026-11-08, second run):** still 0 retro runs (`bracket`, sir). Papers on self-improving harnesses (arXiv 2610.30499, 2610.18813) [secondary: read from a list's summaries] find gains during development overstate held-out gains, and accept a change only if it holds on fresh validation data: a revived retro loop should check each lesson on held-out cases before adopting it.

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
**Update (2026-11-08, second run):** the full bench makes this concrete: on three single-feature cases `/sir:build` averaged $3.01 and 596 s against plain Claude's $0.12 and 31 s, with equal results. A routing rule (small, well-specified changes skip the fan-out, or use one independent critic) is the cheapest place to recover most of that cost.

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
**Status (2026-11-08, second run): fixed** (PR #35). `docs/threat-model.md` says what the gate stops, what it doesn't (prompt injection, egress, code that runs, credentials, `warn` mode, supply chain) and what the user provides, including `permissions.denyInsteadOfPrompting`; `sir build start` warns when `sandbox.enabled` is off (`lib/build.js`, `lib/readiness.js` `sandboxStatus`); `test/threat-model.test.js` checks the settings layers, the warning and the doc. It warns, it does not require a sandbox.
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
**Status (2026-11-08, second run): fixed** (PR #34). `lib/ccversion.js` `MIN_CLAUDE_CODE = '2.1.319'`; `sir build start` refuses below it, `sir init apply` warns, an unknown version only warns; `README.md:14` states it; `test/cc-version.test.js` pins all of it with a fake `claude` on PATH. Claude Code is still at 2.1.319 (no newer release, research 2026-11-08).

### G16 — Live cases load the user's own plugins
**Evidence:** found while building the benchmark: a default headless session on this machine loads 8 user plugins, hooks included (`orca-agent-view`, `swift-lsp`, `productivity`, `cowork-plugin-management`, `cc-plugin-agents-md`, `cc-plugin-telemetry`, `cc-plugin-privacy`, `cc-plugin-plugin-authoring`). `scripts/e2e.js` runs `claude -p --plugin-dir <sir>` without `--setting-sources`, so every live case and pr-check result also tests those plugins, and another machine can get different results. `--setting-sources project,local` loads none of them.
**Fix:**
1. Failing test: `scripts/e2e.js` passes `--setting-sources project,local` (the benchmark already does).
2. Re-run both pr-check live cases to confirm they still pass isolated.
**Done when:** the flag is set and tested, and the live cases pass with it.
**Status (2026-11-08, second run): fixed** (PR #34). `scripts/e2e.js:114,209` pass `--setting-sources project,local` to the case session and the judge; `test/e2e-isolation.test.js` checks both; `hands-off-auto` and `hands-off-build` passed isolated in every pr-check since (PRs #35–#40).

### G17 — Evals run only by hand, so they rot
**Evidence:** `evals/baseline.json` was last updated 2026-10-18. `verify-false-pass` and five other cases could not record results after the input-file convention, and nobody noticed until a new eval failed the same way (fixed in PR #32). There is no CI (removed in PR #27); pr-check runs only the two hands-off cases. Thoughtworks Radar Vol 35 ("harness quality evaluation", Assess): run the evals for the non-deterministic parts on a schedule, nightly or in CI.
**Fix:**
1. A scheduled routine (or cron) that runs `node scripts/e2e.js` over `evals/` and `scripts/eval-report.js --from-e2e` against the baseline, and reports regressions.
2. Update the baseline from those runs, with ≥ 3 runs per case.
**Done when:** the suite runs on a schedule, regressions are reported, and the baseline is never older than 7 days.
**Update (2026-11-08, second run):** the baseline is now 21 days old. Two more live cases run only by hand: `hands-off-build-parallel` (the only end-to-end check of the 5.2.0 parallel path) and `spec-draft`; pr-check runs neither, and since PR #39 it runs its two live cases only when shipped paths change.

### G18 — No way to see what sir will do before it does it
**Evidence:** Thoughtworks Radar Vol 35 puts "agent skill cognitive surrender" at Caution: adopting large community skill libraries without understanding them. sir is such a library for its users: 13 skills, 6 agents and 13 hook handlers. Traces and receipts explain a run afterwards; nothing shows the steps, agents, commands and permissions of a skill beforehand.
**Fix:** a `sir explain <skill>` command (or a generated `docs/skills.md`) listing each skill's steps, the agents it spawns, the CLI commands it runs and its `allowed-tools`, generated from the skill files, with a test that it stays current.
**Done when:** the command or generated doc exists and a test fails when it drifts from the skills.
**Update (2026-11-08, second run):** Kiro CLI 3.0 shows a workflow's plan before it starts, and OpenHands v1.37 draws a diagram explaining each automation, so competitors now do this.

### G19 — Two parallel-build guardrails are prose only
**Evidence:** found reviewing 5.2.0 (PR #36). (1) `skills/do/SKILL.md` "A batch" keeps `sir task active` on the batch's first task "so the done-gate waits on every agent you start for the batch". But `hooks/bin/done-gate.js` checks only the active task's step, so once that task is checkpointed `done` (Step 7, per task) a Stop is no longer blocked while the other tasks are mid-run; no test covers a batch (`test/done-gate-agents.test.js`). (2) `agents/implementer.md` says to work only in your own worktree, but `lib/policy.js` `inTaskWorktree` allows a write into *any* `.claude/worktrees/<name>/`, so one implementer can write into a sibling task's worktree. Both break the repo rule that every prose guardrail has a mechanical check.
**Fix:**
1. Failing test: a batch of two, the first `done`, the second `implementing` → the done-gate blocks a Stop (e.g. the gate checks every task this session holds a lease on, not only the active one).
2. Failing test: an implementer spawned for task A is denied a write in task B's worktree (e.g. record each implementer's worktree at spawn in `agent-runs`, keyed by tool_use_id, and confine to it).
3. Run `hands-off-build-parallel` again after both.
**Done when:** both tests pass and the live case still passes.
**Status (2026-11-08): fixed.** `hooks/bin/done-gate.js` checks every task the session holds a live lease on. `lib/policy.js` binds each `sir:implementer` (by `agent_id`, per session) to the first task worktree it writes and denies any other, and `hooks/bin/agent-end.js` releases the lane when it stops. `test/batch-guardrails.test.js` (7 tests) covers the batch stop, other sessions, expired leases, waiting on agents, cross-worktree writes, a held worktree, and the lane release. Live `hands-off-build-parallel` passed 6/6 with no denials ($2.74, 399 s). Not directly observed: whether the lanes bound in that run, because e2e removes a passing workspace. The hook tests use the subagent input shape (`agent_id`, `agent_type`).

## Evidence
<!-- gaps:evidence:start -->
Measured 2026-11-08 by `node scripts/gaps.js evidence`. Repos: this one plus those the user chose to include.

| Repo | Tasks with verdicts | Verdicts | Non-PASS | Refuted | Re-verified tasks | Retro runs | Repeat incident rate | Tokens / accepted change |
|---|---|---|---|---|---|---|---|---|
| sir | 10 | 66 | 0 | 0 | 0 | 0 | 0.43 | 3891406 |
| bracket | 70 | 344 | 0 | 0 | 0 | 0 | 0.84 | 397531086 |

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
- OpenSpec v1.15–1.16.1: delta specs; `validate` fails and `archive` refuses on a requirement under an unrecognized section (1.16.1) — https://github.com/Fission-AI/OpenSpec/releases
- Zhang et al., *Rethinking Verification in Agent Harnesses* (arXiv, Oct 2026): 17 verification designs × 7 models; an independent critic +3.9–9.5 pp at 1.0–1.25× cost, completion gates gain more at higher cost [abstract read] — https://arxiv.org/abs/2610.34577
- Vats & Golev, *The Scaffold Effect in Coding Agents* (arXiv, Jun 2026): same models, harness choice changes tokens per solved task up to 40×, pass rates 0–8 pp; rank by pass rate under token and latency budgets — https://arxiv.org/abs/2607.22585
- Lewis, *Same Model, Different Harness* (arXiv, Aug 2026): context management raised SWE-bench Verified fail-to-pass 28% → 49% under a 20k window — https://arxiv.org/abs/2608.26218
- Self-improving harness papers (arXiv 2610.30499, 2610.18813; HarnessMM 2610.32813, about 29.5% fewer tokens) [secondary: summaries in Awesome-Agent-Harness issue #42] — https://github.com/Gloriaameng/Awesome-Agent-Harness/issues/42
- Kiro CLI 3.0–3.1 (Nov 2026): "Approve for me", `/sandbox`, workflows show their plan first, PreCompact/PostCompact hooks — https://kiro.dev/changelog/
- OpenHands v1.37.0: a diagram explaining each automation — https://github.com/All-Hands-AI/OpenHands/releases/tag/v1.37.0

## History
<!-- gaps:history:start -->
| Date | Score | Open | Partial | Fixed | Note |
|---|---|---|---|---|---|
| 2026-11-07 | 0 | 14 | 0 | 0 | first review: 14 gaps from the harness landscape review |
| 2026-11-08 | 55 | 9 | 2 | 8 | G19 fixed: done-gate over the batch, one worktree per implementer; live parallel case 6/6 |
<!-- gaps:history:end -->
