# Gaps

Where sir falls short of its own goal: **hand it a spec and let it run, and get a verified, working feature as a PR**. Measured against sir's real usage and against other harnesses, articles and best practices. `/gaps` (`.claude/skills/gaps/SKILL.md`) re-runs the review: it re-measures, re-researches, updates the statuses and the plan below, and recomputes the score. The score and History come from `node scripts/gaps.js score`; never edit them by hand (`npm run lint` checks them).

## Score
<!-- gaps:score:start -->
**Score: 0/100** · open 14 · partial 0 · fixed 0 · weighted debt 30 of 30
<!-- gaps:score:end -->

How it is computed: 100 × (1 − debt ÷ total). Each gap weighs **high 3, medium 2, low 1**; an **open** gap counts fully, **partial** half, **fixed** not at all. Fixed gaps stay in the table, so fixing raises the score and finding new gaps lowers it.

## Top actions
Ordered for the goal (a spec in, a working feature out): fix the input, make the judge real, close the safety hole, then measure.
1. **G5: make `/sir:spec` brainstorm and end with an agreed plan.** Every later build, including the measurement runs in 4, starts from the spec. About a day of skill text plus a contract test. First step: the failing contract test for the shape step and the plan hand-off.
2. **G2 with G1: measure against hidden tests.** Today's verifier catches a visible bug behind a weak test (eval `verify-test-shaped-ac`, 2/2), so the 515 PASSes may be right. Only ground truth can tell: run sir on 3 tasks with acceptance tests it never sees, and audit 10 `bracket` tasks. Fix the cost metric (G3) so the comparison has real dollars. First step: pick the 3 tasks and write their hidden tests.
3. **G7: a verifier that drives the running product** (Playwright, CLI or HTTP), if the measurement shows misses that reading code can't catch.
4. **G12: refuse a hands-off build without sir's hooks.** Built on `feat/build-hook-check`; it counts as fixed once merged.

5. **G11: parallel tasks in `/sir:build`, opt-in.** Planned in `work/briefs/parallel-build.md`; next is `/sir:plan feature parallel-build`.

Later: G4, G6, G8 (they make sir easier to use, not more likely to ship a working feature); G9, G10, G13, G14 (or record a decision in docs/architecture.md).

## Where sir fits
sir sits where three approaches meet: spec-driven development (Spec Kit, Kiro: spec → plan → tasks), methodology plugins (superpowers, Compound Engineering: worktrees, TDD, review, a branch that ends in a PR), and Anthropic's long-running-harness pattern (a contract for "done", a separate skeptical evaluator, state in files, resume). Its real difference is enforcement: deterministic CLIs, a fail-closed policy gate, receipts, and a rule that every prose guardrail has a mechanical check. Most of the field (superpowers, BMAD, GSD, memory banks) is prompts plus a bootstrap hook. On mechanical rigor sir is ahead of nearly everything; the gaps are about whether that machinery is producing signal, and whether anyone has measured that it beats plain Claude Code.

## Gaps
| ID | Gap | Severity | Status | Done when |
|---|---|---|---|---|
| G1 | Nobody knows whether 515 PASS verdicts and 0 FAILs in real use are right | high | open | A sample of real tasks is checked against acceptance tests the build never saw (with G2), and either the verdicts hold or the misses become eval cases |
| G2 | No evidence sir beats plain Claude Code (no with/without or per-component evals) | high | open | `claude plugin eval` with/without arms, ≥ 3 runs per case, a reported delta, and one ablation (refuter or surveyor) on record |
| G3 | Cost metric counts cache reads at full weight; budgets don't count subagents or stop work | high | open | Tokens are cost-weighted (or reported in USD) per accepted change, the build budget includes subagents, and a test pins both |
| G4 | The learning loop is unused: retro never runs, repeat incidents stay high | medium | open | A build ends by running or prompting `/sir:retro`, and a real repo's repeat incident rate falls across two windows |
| G5 | `/sir:spec` interviews but doesn't brainstorm or end with an agreed plan; its hand-off contradicts PDLC.md | high | open | `/sir:spec` has a shape step (challenge, 2–3 approaches, a pick) and its hand-off always leads to `/sir:plan feature`; a contract test checks both |
| G6 | Ceremony isn't sized to the change: two specs per feature, no documented quick path | medium | open | PDLC.md documents a small-change path, and the product spec and feature spec are merged or the duplication is justified in docs/architecture.md |
| G7 | No user-level evaluator: verifiers read code and run unit checks, never use the running product | high | open | A verifier mode runs the app (Playwright, CLI or HTTP) against each requirement, and an eval shows it catching a bug that unit checks miss |
| G8 | Specs drift after merge: nothing checks `docs/features/*.md` still matches the code | medium | open | A `sir spec drift` check (or review profile) flags a requirement the code no longer meets, with a test |
| G9 | All review comes from one model family | low | open | An optional second-model reviewer is supported and documented, with an eval comparing findings |
| G10 | No threat model for hands-off runs: prompt injection, network egress, sandboxing | medium | open | docs/ has a threat model, `/sir:build` recommends or checks a sandbox, and the gate's limits are stated |
| G11 | Tasks run one at a time: no parallel worktrees, and implementation runs on the main session's model | medium | open | With `build.parallel` > 1, independent tasks in a `/sir:build` run at once in their own worktrees on the routed implement model, are verified as today and integrated in dependency order; deterministic tests and a live parallel build case pass |
| G12 | A hands-off run can start with sir's hooks not loaded | medium | open | `sir build start` refuses (or warns) when this session has no sir hook trace, with a test |
| G13 | Claude Code only, while others ship to many harnesses and AGENTS.md is a standard | low | open | docs/architecture.md records the decision, or the core CLI and skills run on a second harness |
| G14 | No skill that diagnoses a failed or expensive run from its traces | low | open | A `/sir:diagnose` (or metrics mode) explains one real failed run from `.sir/runs` |

## Plan

### G1 — Nobody knows whether the 0 FAILs in real use are right
**Evidence:** `bracket`, `long-light` and sir together have 515 verifier and refuter verdicts, all PASS, with 0 refuted. Most ACs are shaped like tests: in `bracket`, 267 of 292 say "`pytest …` passes and asserts …", written by the agent that wrote the code, and `/sir:do` Step 5 makes the checks green before verification starts.
**What was ruled out (2026-11-07):** that the verifiers just re-run the producer's tests. The eval `verify-test-shaped-ac` gives a test-shaped AC, a weak test that passes, and code that ignores the upper bound. Today's verifier FAILed AC1 in 2 of 2 runs by reading the test and the code (`verify-false-pass` covers a wrong implementation behind a passing test). So the verifiers catch a bug they can see in the changed code. Independent verifier-written checks were planned for this and are **not** built: they would add cost without changing this result.
**Still open:** either the features are correct, or the real misses are subtler than a visible missing branch. Nothing tells these apart without ground truth.
**Fix:**
1. With G2: run sir on 3 tasks that have hidden acceptance tests, and record which verifier PASSes the hidden tests contradict.
2. Audit a sample of 10 `bracket` tasks by hand (or with a fresh agent given only the spec): does the code meet the requirement?
3. Each miss found becomes an eval case first; only then change the verifier.
**Done when:** a sample is checked against hidden tests or an audit, and either the PASS verdicts hold or every miss found has an eval case.
### G2 — No evidence sir beats plain Claude Code
**Evidence:** `evals/baseline.json` cases are all at 100% with 1 run each; the baseline is weeks old. `claude plugin eval` supports with/without-plugin arms and 3 runs by default, and reports the delta; its docs name delta ≈ 0 (skills not firing) as the most common first finding. Anthropic removed scaffolding as models improved and kept only what measured well.
**Fix:**
1. Pick 3 cases that reflect the goal (a spec to a feature), with hidden acceptance tests the run never sees.
2. Run with and without the plugin, 3 runs each; record the delta and cost in `evals/history.jsonl`.
3. One ablation: verification without the refuter, or `/sir:do` without the surveyor.
**Done when:** a delta with ≥ 3 runs per arm, and one ablation, are on record.

### G3 — The cost metric is wrong and budgets don't bite
**Evidence:** `lib/trace.js` adds `cache_read` into `total` at full weight, so `tokens_per_accepted_change` reads 3.9M (sir) and 323M (`bracket`). `long-light` reports 160M per accepted change with 0 tasks shipped, which looks like a separate bug. `sir build budget` excludes subagents; enforced budgets are deferred in IDEAS.md. Full harnesses typically cost 10–20× a solo run (Anthropic: $9 vs $200).
**Fix:**
1. Failing test: cache reads are weighted (or a separate field), and the metric uses the weighted total.
2. Report USD per accepted change by model alias.
3. Count subagent usage in the build budget; investigate the `long-light` zero-shipped case.
**Done when:** a test pins weighted totals, metrics report USD, and the budget includes subagents.

### G4 — The learning loop is unused
**Evidence:** `bracket` has 0 retro runs and a repeat incident rate of 0.84 (sir: 0.43). Compound Engineering makes writing learnings back part of every cycle.
**Fix:**
1. `/sir:build`'s report ends with a retro prompt when the repeat incident rate passes a threshold.
2. Or run `sir retro` in report-only mode at the end of each build and list its candidates in the PR.
**Done when:** a build ends with retro output, and a real repo's repeat rate falls across two windows.

### G5 — `/sir:spec` doesn't brainstorm or end with an agreed plan
**Evidence:** `skills/spec/SKILL.md` is a fixed 12-topic interview; its guardrails forbid any plan. It never proposes alternative approaches or questions the idea. Step 6 sends a feature straight to `/sir:build` ("For risky code, run `/sir:plan feature` first"), while PDLC.md says to plan and approve before every build. The owner wants `/sir:spec` to brainstorm and get agreement on a plan.
**Fix:**
1. Contract test: the skill has a shape step and the hand-off leads to `/sir:plan feature`.
2. A shape step between context and interview: restate the idea, challenge it (the problem, a smaller first version, cuts), 2–3 approaches with trade-offs and a recommendation; the pick goes into Decisions already made.
3. End by running `/sir:plan feature` in the same session (recommended), or always name it; make PDLC.md and the skill agree.
**Done when:** the contract test passes and a live spec case shows the approaches and the plan hand-off.

### G6 — Ceremony isn't sized to the change
**Evidence:** the full path writes `docs/features/<name>.md`, then `work/specs/<name>/spec.md`, `plan.md` and `tasks.json`. The common critique of spec-driven tools is a "sea of markdown" and "reinvented waterfall" (Scott Logic, Thoughtworks; in one example a bug fix became 16 ACs). Kiro has Quick Spec; superpowers allows a short chat agreement for small changes. `/sir:task add` → `/sir:do` exists but PDLC.md doesn't offer it as the quick path.
**Fix:**
1. PDLC.md: a "Small change" path (`/sir:task add` → `/sir:do` → `/sir:ship`).
2. Decide whether `/sir:plan feature` can take the product spec as its spec, skipping the second one.
**Done when:** the quick path is documented and the two-spec question is decided in docs/architecture.md.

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

### G9 — All review comes from one model family
**Evidence:** specialists and validators all run on Claude aliases. OpenAI ships `codex-plugin-cc` with adversarial review inside Claude Code; reports say each model catches different bugs [anecdotal].
**Fix:** an optional review specialist that shells out to a second model's CLI when configured; record its findings like any other.
**Done when:** documented, optional, and one eval comparing upheld findings with and without it.

### G10 — No threat model for hands-off runs
**Evidence:** the policy gate covers destructive and protected actions, but says nothing about prompt injection from repo or web content reaching agents, or about network egress. Auto mode's classifier misses about 17% of real overeager actions (Anthropic). Willison and INNOQ argue for sandboxing with network control for unattended runs. Skill supply-chain attacks are real (Snyk: 76 malicious payloads in about 4k skills).
**Fix:**
1. `docs/threat-model.md`: what the gate stops, what it doesn't, what the user must provide.
2. `/sir:build` recommends `/sandbox`, or `sir build start` warns without it.
**Done when:** the doc exists and a test checks the warning.

### G11 — Tasks run one at a time
**Severity:** raised from low to medium (2026-11-08). The 5.0.0 removal of multi-task `/sir:do` rested on "adds surface nobody uses" (`work/specs/hands-off-prereqs/spec.md:13`), but the owner's projects ran 3–4 tasks at once and a session offered to keep doing so off the supported path.
**Evidence:** `/sir:build` is sequential; a one-task build took 19 min in the bench smoke run. The parallel path also put implementation on the routed `implement` tier (a cheaper model); now `/sir:do` implements on the main session's model. Sequential still gives real benefits for dependent tasks: no merge step (`sir build integrate` fast-forwards), one verified path, the session that surveyed also implements.
**Fix:** `work/briefs/parallel-build.md` (branch `feat/parallel-plan`): opt-in `build.parallel`, batches of ready tasks with no overlapping files, a restored `sir:implementer` confined to its worktree, verification unchanged, cherry-pick integration with a requeue-then-stop fallback on conflict, subagents counted in the budget (with G3).
**Done when:** with `build.parallel` > 1, independent tasks in a `/sir:build` run at once on the routed implement model, are verified as today and integrated in dependency order; the deterministic tests and a live parallel build case pass.
### G12 — A hands-off run can start without sir's hooks
**Evidence:** `/reload-plugins` reported 0 hooks in a session where sir was expected. `/sir:build` without the gate, done-gate and return validator runs unguarded.
**Fix:** failing test: `sir build start` refuses or warns when the current session has no `session-start` trace from sir's hook.
**Done when:** the test passes.

### G13 — Claude Code only
**Evidence:** superpowers ships to about 16 harnesses; AGENTS.md is now a Linux Foundation standard. sir depends on Claude Code hooks, EnterWorktree and the plugin system.
**Fix:** record the decision in docs/architecture.md (likely: stay Claude-only; the CLI is already portable).
**Done when:** recorded.

### G14 — No skill that diagnoses a run
**Evidence:** traces, receipts and policy decisions exist, but nothing reads them back to explain a failed or expensive run. superpowers ships `diagnosing-superpowers`.
**Fix:** a `sir diagnose <run|task>` command that summarizes a run's trace: stages, denies, repairs, cost, where it stopped.
**Done when:** it explains one real failed run.

## Evidence
<!-- gaps:evidence:start -->
Measured 2026-11-07 by `node scripts/gaps.js evidence`. Repos: this one plus siblings with `.sir/config.yaml`.

| Repo | Tasks with verdicts | Verdicts | Non-PASS | Refuted | Re-verified tasks | Retro runs | Repeat incident rate | Tokens / accepted change |
|---|---|---|---|---|---|---|---|---|
| sir | 10 | 66 | 0 | 0 | 0 | 0 | 0.43 | 3891406 |
| bracket | 55 | 292 | 0 | 0 | 0 | 0 | 0.84 | 323189729 |
| long-light | 51 | 157 | 0 | 0 | 1 | 0 | 0.88 | 160212261 |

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

## History
<!-- gaps:history:start -->
| Date | Score | Open | Partial | Fixed | Note |
|---|---|---|---|---|---|
| 2026-11-07 | 0 | 14 | 0 | 0 | first review: 14 gaps from the harness landscape review |
| 2026-11-08 | 0 | 14 | 0 | 0 | G11 raised to medium: the parallel path was in use; plan in work/briefs/parallel-build.md |
<!-- gaps:history:end -->
