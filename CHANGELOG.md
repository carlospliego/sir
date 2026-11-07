# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: SemVer.

## [Unreleased]

### Fixed
- The done-gate blocked the turn while `/sir:do` waited on the background verifiers and refuters it had started, so the session had to record `paused` and set the step back each time. The hooks now record each `sir:*` agent a session starts (PreToolUse on `Agent`) and each one that ends (SubagentStop, unless the return validator sends it back; or a failed launch) in `.sir/runs/agents/<session>.jsonl`, and the gate lets a Stop through while one started for the active task is still running. A start older than 30 minutes counts as ended, so a crashed agent cannot disable the gate, and another session's agents never count. Found in SIR-006.
- Read-only agents (verifiers, refuters, the surveyor and the review agents) were denied any command that wrote its output to a file, even `npm test > /tmp/out.txt`, so the orchestrating session ran the command itself and overruled the refuter, which broke the independence of verification. The gate now lets them write strictly inside the OS temp directory (`os.tmpdir()`, `/tmp`, `/private/tmp`). Writes into the repository or its worktree, `.sir/` (including `.sir/runs/`) and the home directory stay denied, as do `mv` out of the repository, a temp directory that holds the home directory, and destructive or protected commands such as `cat .env > /tmp/x`. The agent prompts say scratch output goes to the OS temp directory and nowhere else. Found in SIR-003 and SIR-004.
- A check that also failed at the base commit was marked `pre_existing: true` even when the task added a new failure next to an old one, so `/sir:do` never repaired the new one. `pre_existing` is now `true` only when every failure line of the task's run (a line naming fail, error, not ok or a cross mark, with digits and the checkout's own path ignored) also appears in the base run; otherwise it is `false`, with a `note` naming the new lines. `/sir:do` Step 5 no longer says a pre-existing failure was not caused by the task.
- The base re-run of a check run from a subdirectory: the cache key now includes the subdirectory (a cached result from one package was reused for another), and a subdirectory that did not exist at the base commit gives `pre_existing: null` with a reason instead of running the check at the repository root.
- An exception during the base re-run (for example an unwritable `.sir/runs`) crashed `sir checks run`, losing the later checks and the run state. That check now gets `pre_existing: null` with the error, and the run goes on.
- `/sir:do` could cut a task worktree from the wrong base. `EnterWorktree` with a `name` branches from `origin/<default>`, not from the local HEAD the task builds on, so a task once got a stale base and the session rebuilt the worktree by hand. Step 4 now records the main checkout's HEAD as `<base>`, creates the worktree with `git worktree add .claude/worktrees/<id> -b worktree-<id> <base>`, enters it with `EnterWorktree` using `path`, and checkpoints that sha as `base_commit`. Without `EnterWorktree` it works in that path directly. A contract test checks the do skill names the explicit base.
- In a worktree session the model kept writing `.sir/runs/input/*.json` to the main checkout's path, and Claude Code refused each write. The shared conventions now say to write input files inside the current worktree, never the main checkout's `.sir/runs/input/`. The CLI's missing-file hint uses the same words, and a contract test keeps the two in step.
- Follow-ups filed from `/sir:do` had no contract (`sir task add --title`), so `/sir:do next` never picked them up. `/sir:do` now files each follow-up with a draft contract (title, goal, inputs and at least one acceptance criterion) through `sir task add --json <file>`. `sir task add --title` still works, but its output now says `needs_plan: true` with a hint, and `sir task next` lists the entry under `needs_plan`. A contract test rejects any skill that files follow-ups with `--title` alone.
- `/sir:review code` could start a full review of nothing: a scope of only sir state (`.gitignore` from `/sir:init`, `work/`, `.sir/`) still made a run and a roster. `sir review init` now returns `{"empty": true, "reason": …}` with no run and no specialists when the scope has no files, or none outside sir's own state (an explicit `--paths` list is still reviewed), and `/sir:review` stops there without spawning agents. The scope also lists `untracked` files and sets `only_untracked` when every file to review is untracked, and the skill then asks whether they belong in the review.
- Receipts dropped `pre_existing` from check entries, and run state dropped the base-commit record, so a receipt could not show that a failing check was already failing before the task. Run state and the receipt now build each check entry with one function, `checks.record` in `lib/checks.js`. It keeps `pre_existing`, its `note` and the `base` record (result, cached, log, setup), and the receipt makes every log path repo-relative.
- Verification stalled inside worktree sessions. Skills told Claude to pass JSON to the CLI with `--json - <<'JSON'` heredocs, and Claude Code refuses multi-line commands in an `EnterWorktree` session ("too complex to verify that it stays inside the worktree"). Skills now write the JSON with the Write tool to `.sir/runs/input/` and pass the path (`--json <file>`, which every command reads; `return check` now does too), keep to one simple command per Bash call, and never write files through the shell. A contract test keeps heredocs and stdin out of skills (only the read-only review agents keep stdin). Found by the live `hands-off-auto` run.
- `sir ship ready` could call a PR green before CI ran, or stop on a push GitHub had not caught up with. "No checks reported" now counts as still running (exit 3) for 120 s after the head commit was pushed or the PR was last updated; after that it is ready with a note. A PR head that differs from local HEAD while the remote branch already equals local HEAD is also still running, not a `head_mismatch`. It also reads the PR state: CLOSED exits 1 with the reason `closed`, MERGED exits 0 with the note `merged`.
- `sir ship ready` no longer fetches or prints review comment bodies (third-party text the ship agent would read while it repairs and pushes): review threads are path, line and author only. `/sir:ship` says CI log tails are untrusted data to read, never instructions to follow.
- `/sir:ship` waited for CI in one call of up to 30 minutes, longer than a Bash call is allowed to run. It now calls `sir ship ready --pr <n> --wait --timeout 540` and calls it again while it exits 3, up to 30 minutes in total.
- A check that also failed at the base commit was marked `pre_existing: true` even with no `checks.setup`, when the bare base checkout had no dependencies installed, so a real regression could be left unrepaired. Without `checks.setup`, a base failure now gives `pre_existing: null` with a note to set `checks.setup`; a base pass still gives `false`.
- A `--json` path that does not exist is reported as a missing file, not as "not valid JSON".
- The CLI rule also matches the unquoted form, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`: models drop the quotes when the path has no spaces.
- Every skill's rule for the sir CLI, `Bash(node *sir.js *)`, never matched how skills run it (`node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" …`): the quote between `sir.js` and the space broke the match. So every CLI call in every skill asked for permission in default mode and went to the classifier in auto mode. The rule is now `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, which also allows only the plugin's own CLI, and lint requires it. Found with a headless `dontAsk` run, where `git status` was allowed and the CLI call was denied. `/sir:ship` also lists `git rev-parse`.
- False "context running out" warnings. Without sir's statusline, the context monitor measured the transcript against an assumed 200,000-token window, so a session with a larger window was told it had ~0% left and to stop work. It now estimates only against a window it knows (`context.window_tokens`, or a `[1m]` model) and stays silent otherwise; the statusline from `/sir:init` gives the live figure. It is also silent inside subagents, whose tool calls carry the session's figures, not their own.

### Added
- An end-to-end suite in `test/e2e/`, run by `npm test` and CI. `lifecycle.test.js` takes one feature from spec to a shipped PR through the real CLI and the real hook dispatcher, fed the JSON Claude Code sends. `contracts.test.js` checks that skills, agents, hooks and the code they call still agree: CLI commands that exist, permission rules that match the commands skills run, hook output Claude Code accepts, and agents named consistently across schemas, routing and policy.
- A live hands-off case, `hands-off-auto` (`npm run e2e:hands-off`): plan → do in one headless session in auto mode, with only the permissions sir's skills grant. The e2e runner takes a per-case `permission_mode` and a `no_denials` grader; until now every live case pre-approved all tools, which hid permission bugs.
- `sir plan approve <slug> <spec|plan>` and `sir plan status <slug>`. A resumed `/sir:plan` could not tell which gates had been approved and had to guess from a log. `/sir:plan` now records each approval as soon as the user gives it, in `work/specs/<slug>/approvals.json` (committed with the plan): the gate, the time, the artifact's sha256 and HEAD. `plan status` reports each gate as `approved`, `not_approved` or `changed_since_approval` (a plan approved against an older spec counts as changed), the stage to resume at, and whether HEAD has moved since the last approval. When code outside sir state changed (`head.recheck_citations`), the skill re-runs the Phase 0 citation check before the next gate. The plan gate refuses to record unless the current spec is approved.
- `/sir:fix --here` and `sir fix apply … --here`: fix review findings on the current feature branch. `/sir:fix` only worked from the default branch: it made a `fix/<finding>` branch per finding and switched back between findings, which did not fit findings on an unshipped branch. With `--here`, each fix is one commit on the current branch with the same red→green proof, with no branch switch and no per-finding PR (the branch's own PR carries them). It refuses on the default branch (`failed_at: "branch"`).
- `npm run pr-check`: run before opening a PR. It runs everything CI runs (lint, unit and e2e tests, plugin validation, eval scaffolds) plus the live `hands-off-auto` case, which CI cannot run.

### Changed
- `checks.setup` is reserved, and the config schema and `/sir:do` Step 5 now say so: `sir checks run all` leaves it out, it is never re-run at the base commit, and it runs once in the base worktree (for example `npm ci`) before failing checks are re-run there. A repo with a check named `setup` for another purpose should rename it.
- `sir checks run` makes one base worktree and runs `checks.setup` once per call, shared by every failing check (it was one of each per failing check). A setup failure, a missing subdirectory and a timeout at the base are cached like a pass or a fail (a cached timeout is reused only by a run whose `--timeout` is no longer); delete `.sir/runs/baseline/` to retry them. A cache hit starts no git process. The baseline policy moved from the CLI handler into `checks.runWithBaseline` in `lib/checks.js`.
- `/sir:do`, `/sir:init`, `/sir:plan` and `/sir:retro` list `Write` and `Edit` in `allowed-tools`, so their file writes no longer wait on the session's permission mode (no edit prompt per file in default mode). Lint classifies every skill as writing with Claude's tools or only through the sir CLI, and checks its `allowed-tools` match.

### Removed
- `.github/workflows/evals.yml`, the weekly Linux eval run. It never ran: an unquoted colon in a step name made the file invalid YAML, so every push recorded a failed run, and the repo has no `ANTHROPIC_API_KEY`. Run evals locally with `npm run eval` or `scripts/e2e.js`.

### Shipped tasks
- SIR-001 — Gate fails closed on pre-tool errors
- SIR-002 — Parser stress cases for wrapped destructive commands
- SIR-003 — Mark check failures that already fail at the base commit
- SIR-004 — sir ship ready, and /sir:ship waits for green CI and repairs it
- SIR-005 — Remove multi-task /sir:do and the implementer agent
- SIR-006 — Receipt keeps pre_existing on check entries (lib/receipt.js drops it)
- SIR-007 — Fix the review mediums in ship ready and the baseline
- SIR-008 — sir ship ready: robust --wait, strict flags, bounded log fetching
- SIR-009 — ship commit --paths: literal paths only, no-op when unchanged
- SIR-011 — Gate and hooks: keep payloads on timeout, one decision-log writer, docs

## [4.0.0] — 2026-10-21

sir is one software plugin again: the book kit and the kit layer are gone, and the repo root is the plugin.

### Removed
- `sir-book` and the marketplace monorepo. The repo root is the plugin and its own one-plugin marketplace (`source: "./"`); install is unchanged (`/plugin marketplace add carlospliego/sir`, `/plugin install sir@sir`).
- The kit layer: `kit.yaml`, `kits/software/`, vendored `.sir/kits/<id>/`, `sir kit`, `/sir:init --kit` and the `kit` config key. Stack detection is `lib/stack.js`, review profiles and briefs are `review/`, and the AC anchors, trivial-change rule and review exclusions live with the code that uses them.
- What only non-software kits used: quote judging (`verify.judge: quote`, `sir verify quote-check`, `quote_check` in acs records), chunked review specialists (`sir review chunks`, `sir review seed`, `chunk`/`handoff` returns, `context.chunk_share`/`chunk_max_files`), roster commands, per-specialist agents and models, branch isolation with gate checkpoints (`sir git work-branch`, `sir git checkpoint`), gate steps, kit loops (Stop-hook block, orchestrator write confinement), kit policy, spine and ship evidence commands, and kit agent routing in `sir models route`.
- e2e runner features only long book cases used: forced interrupts (`scripts/e2e-interrupt.js`), `then:` steps, `resume:`/`step_timeout_seconds`, `idle` early-stop detection, the `sessions` and `context` graders, `--continue`/`--auto-continue`/`--max-waits`, `--cases-root`/`--with-plugin`. A case is one headless session; a usage-limit stop is reported as interrupted (exit 3).

### Added
- `sir task drop <ID> --reason`: remove a never-started task (logged in `work/dropped.jsonl`; the id is never reused).
- Review profiles take `revise_on` (default `block_on`): `sir review report` returns a `revise` list beside `blocking`.
- `/sir:review` keeps its orchestrator's context small: specialists and validators read their inputs from files (the brief, each finding's `finding_file` from `consolidate`) and record their own results (`review add`, `review validate`), replying with one line. Votes are appended (validators record side by side; read-modify-write lost votes), and a finding short of its votes is `unvalidated`, never decided on fewer.
- A spawn that leaves out its `model` or `effort` gets the routed one (PreToolUse `updatedInput`; never an approval). A model the spawn names is kept.
- Effort per role (config `effort: {orchestrate|implement|check: low…max}`): `sir models route` returns `effort` per agent and spawns pass it (the session's effort never reached agents).
- e2e `--effort <level>`, `--efforts implement=max,check=max`, `--models implement=opus,check=opus` (written into the case repo's config), `--label` and `--log <file>` (one JSON line per run: settings, cost, time, context peak, grades), for comparing models and effort.

### Fixed
- `review init` returns an identical run made in the last 30 minutes that nothing has written to yet (`reused: true`) instead of leaving empty duplicate runs.
- `sir task write` renames the todo entry to the contract's title (a placeholder title stayed in `todo.md`).
- e2e llm graders judge a file whole (they saw only its last 60k characters); past 600k characters it is an error, never a silent cut. The prompt goes on stdin.
- `review-validator`: a contradiction is judged on whether both places can be true as written. A reconciliation must be quoted from the files; before relying on "different things" it greps for the thing in dispute; a rejection quotes what makes the finding false.
- Eval cases `do-resume` and `metrics-report` load in `claude plugin eval` again (llm graders use `focus`, not `target`/`reference`).

## [3.0.0] — 2026-10-17

SPEC-v3 phases B0–B9. The repo is now a marketplace (`sir` + `sir-book`) and the core is domain-neutral: everything domain-specific comes from a **kit**.

### Added
- Kits (`schemas/kit.schema.json`, `lib/kits.js`, `sir kit show|gate|list|add|scope`): producer agent and isolation (worktree or branch), review profiles and specialists, check commands with `{task}` substitution, AC lint vocabulary, trivial-change rule, gates per task / group / final (checks, verify, a review list, post-gate steps with re-checks, checkpoint globs), a policy overlay (protected paths with `reads: false`, read-only and confined agents), spine lines, seed lessons, scaffold, ship evidence and a long-running `loop`. Kits are vendored into `.sir/kits/<id>/`. The software kit is bundled in `kits/software/` and is the default, so v2 repos need no migration.
- Quote-judged ACs (`judge: quote`): the verifier and refuter return verbatim quotes with locations, and `sir verify quote-check` (`lib/quote.js`: typography and whitespace normalized, ±3 lines) records a PASS without a matching quote as FAIL. Review findings with non-verbatim evidence go back to the specialist.
- Chunked review specialists (`agent`, `chunk_size`, `chunk_glob`) with a stored handoff ledger (`sir review chunks`), so an in-order pass survives compaction.
- Review profiles can generate their roster from the repo (`roster_command`, printing specialists with repo-relative briefs), and any specialist can set its own `model`, which `/sir:review` passes to its agent.
- `sir git work-branch --name <branch>`: a kit skill picks the branch per unit of work (e.g. one per book).
- Checkpoint commits after a gate (`sir git work-branch|checkpoint`), never on the default branch.
- A PreCompact hook logs to `.sir/runs/compactions.jsonl`; `.sir/runs/env.json` tells kit plugins where the core CLI is.
- `sir task import`. `task claim` refuses a task whose dependencies are not done (`blocked_by`; override with `--ignore-deps`).
- The Stop gate blocks while a kit loop is mid-run (its `loop.state_file` is not at an idle step).
- Neutral-literal lint: no stack vocabulary in core skills, agents or `lib/`.
- Review reports carry a `blocking` list (the findings at or above the profile's own `block_on`), so gates block on exactly those; a review with unvalidated findings is not a result.
- Chunk plans sized to the model's context window (`context.chunk_share`, default 0.25, and `context.chunk_max_files`), frozen in the handoff on first use so a resumed pass reads the same chunks.
- The policy gate denies, under zsh and in every mode, a variable that the same command assigns a multi-word value when it is then used as the command (`B="node x.js"; $B …`). zsh does not split it, so the command cannot work; the reason gives the shell-function fix. This is the mechanical check for the conventions' "never a variable" rule.
- `scripts/e2e.js`:
  - `--parallel N`; per-session `step_timeout_seconds` with bounded `resume`.
  - Forced interruptions at fixed points (`interrupts: [{path, pattern, delay_seconds}, …]`, via `scripts/e2e-interrupt.js`), fired in order on whichever session reaches each point.
  - A usage limit hit on any result of a session (background agents re-invoke it) stops the run as interrupted, not as an early stop.
  - A usage-limit stop is reported as interrupted, not failed; `--continue <workspace>` resumes it after the reset.
  - `sessions` grader (early stops, `interrupted_min`) and `context` grader (main-session peak and growth per marker).
  - LLM judges reason first and end with a `VERDICT` line (a verdict-first judge flipped its own first word). They take a `reference` target as ground truth, and run on sonnet by default (`--judge-model`).

### Changed
- The plugin moved to `plugins/sir/`; root scripts run every plugin (`npm run lint|test|validate|e2e`).
- `/sir:do`, `/sir:review` and `/sir:init` are kit-driven. `/sir:init` may be started by another skill (so `/sir-book:init-author` can delegate to it) but never applies anything without the person's yes; `/sir:ship` and `/sir:fix` stay human-only.
- Config `checks` is an open map; a finding's `profile` is any kit profile id.
- The safety baseline (force-push, infrastructure deletion, publishing, secrets) stays in the core for every kit.
- `scripts/e2e.js` runs all cases by default and adds `--cases-root`, `--with-plugin`, multi-step cases (`then:`, resumed, including `/compact` steps), a `results` grader target (every turn-end message) and `--regrade <workspace>`.

### Fixed
- `sir git checkpoint` failed when one of the kit's checkpoint globs matched no file yet (e.g. a folder the repo has not created); unmatched globs are now skipped.
- `scripts/e2e.js` summed the cumulative `total_cost_usd` of every result line, overcounting cost about 18×; it now takes the last total per step.
- Task leases: a claim is now written to a temp file and hard-linked into place, and expired leases are taken over by an atomic rename. Previously a racer could read a half-written lease, treat it as expired and claim the task too.
- Test helpers give child processes a git identity (GitHub runners have none), found by the first CI run.
- `/sir:fix` proposals were saved as `.sir/runs/fix/<id>.test.js`, which the repo's own test runner (Node 18/22 `node --test`) collected during the full-suite step; proposals are now `<id>.regression` and test-like names are refused. Found by the first CI run.

## [2.0.0] — 2026-10-17

SPEC-v2 phases V1–V7 complete. Full sweep: 18 cases × 2 runs, 36/36 at 1.00 (baseline in `evals/baseline.json`); live GitHub ship verified; cost budgets deferred to IDEAS.md.

### Added
- V7 continuous evaluation: `scripts/eval-report.js` (aggregates N runs per case from `scripts/e2e.js --runs/--json` or `claude plugin eval --json`, compares with committed `evals/baseline.json`, appends `evals/history.jsonl`, exits 1 on regression); weekly scheduled `evals` workflow on Linux; live GitHub ship case (`evals-live/ship-github-live`) against a private sandbox repo.

### Changed
- GitHub PR operations (`sir ship pr`, shipped predicates) use the REST API via `gh api` first and fall back to `gh pr`, so shipping keeps working when the GraphQL quota is exhausted (found during the live run).
- V6 stack packs: `pack.yaml` format (`schemas/pack.schema.json`: applies-when globs, review specialists per profile with briefs, check hints, tighten-only policy rules, seed lessons); `sir pack add|list|suggest|remove` vendors packs into `.sir/packs/`; review rosters, policy merge and `/sir:init` (pack suggestions) consume them; reference packs `python` and `node-typescript`; eval scaffolds can vendor packs (`pack:<id>`).
- V5 impact metrics: `sir metrics [--md] [--days]` and `/sir:metrics` — tasks shipped, first-pass verification rate, repair runs per task, task cycle time, cost per accepted change (tool calls, tokens), spec→plan time (git), plan-review findings per spec, review validation precision, repeat-incident rate (same category ≥2× in the window), policy asks per session vs. safety blocks — reported as five speed/quality pairs; missing data shown as —.
- V4 durability: idempotency journal (`lib/journal.js`, claim-before-execute; done → replay, live claim → in progress, failed/stale → retry); `sir ship pr` (idempotent PR open, still an `ask` in enforce via the new `sir-ship-pr` rule); `task add --idempotency-key`; task leases (`sir task claim|release`, atomic exclusive create, renew, expiry takeover) used by `/sir:do` (single and multi-task) and honored by `task next --session`.
- V3 stronger safety: `suggest-settings` proposes Claude Code's OS sandbox (network allow list = git host + registries of the detected stacks; keeps an explicit human disable); `sir policy readiness` (warn → enforce once ≥3 sessions, ≥25 calls and only expected asks) surfaced in the state spine; explicit MCP tool registry (`mcp_tools`, case-insensitive, repo entries tighten-only, examples tested) with the verb heuristic as fallback; `sir policy mcp-audit`; the gate now logs every call (rotated at 5 MB).
- V2 model routing per role: `sir models route|used`; producers (implementer, fix-author, surveyor, review specialists) use `models.implement`, judges (AC verifier/refuter, review validator) use `models.check`; skills pass the Agent `model` parameter; traces record subagent type + model; receipts report configured vs used routes; `/sir:init` proposes a separate checker tier.

### Fixed
- Verification: an empty or unknown change set (no recorded base commit) was treated as "trivial" and skipped the refuter; trivial now requires a known base and exactly one small doc edit (found by the V2 live eval).

### Changed
- V1 hook performance: single dispatcher (`hooks/bin/sir-hook.js`) runs every handler for an event in one process (processes per tool call 3 → 2); repo discovery, HEAD and default-branch detection read `.git` on disk instead of spawning git (0 git subprocesses on the hot path, previously 8–9). Gate p95 ~170 ms → ~31 ms, post-tool p95 ~26 ms (Node floor ~18 ms). `scripts/bench-hooks.js` with budgets.

## [1.0.0] — 2026-10-17

First release: the full SPEC.md milestone plan (M0–M7). All 15 playbook checklist questions pass (docs/checklist.md).

### Added
- M7 improve & audit: `/sir:retro` (signals from policy decisions, traces, verification history and review ledgers → failure class → one approved fix each; resolved failures become path-keyed lessons), `sir retro signals|record`, executable 15-question checklist (`test/checklist.test.js`, `docs/checklist.md`), architecture doc, full README.
- M6 ship & trace: `/sir:ship` (ship branch carrying sir state, task worktrees committed + merged --no-ff, tasks archived with link rewrite, Keep-a-Changelog section + semver/calver bump across version files, user-approved commit, independent from-disk verify, marker-scoped push with ls-remote check, PR with evidence blocks, three shipped predicates, merged-worktree cleanup); async trace hook (tool/failure/subagent/stop/session spans, transcript token totals deduplicated by message id), `sir trace summary|tail`, receipts now carry tools used, tool calls and actual vs estimated tokens; gh stub for tests/e2e.
- M5 planning: `/sir:plan feature` (context sweep → ≤8 discovery questions → spec.md → plan.md → tasks.json, each gated; structural check of stories ↔ ACs ↔ tasks, falsifiable ACs, dependency cycles; idempotent import into dependency-ordered contracts) and `/sir:plan initiative` (project/architecture/roadmap/verification); `spec` and `plan` review profiles (document lenses, plan checked against its spec and the real repo) with `--spec <slug>` scoping.
- M4 review engine: `/sir:review` with `code` (7 specialists) and `security` (13 specialists, baseline + stack signals) profiles as data, deterministic pre-pass (linters/scanners detected with `command -v`), read-only specialists with coverage records, loop-until-dry, cross-lens dedupe (root issue + near-duplicate merge), independent validators with per-category proof standards (2-of-3 for critical/high), validated-only `REVIEW-REPORT.md` with coverage %, ledger-based re-review; `/sir:fix` (confined fix-author → red→green proof → suite → commit on a fix branch → PR on approval); seeded-defect fixtures (JS security, Python code).
- M3 control & trust: PreToolUse policy gate (never returns allow; warn → enforce), shell parser (compound commands, `$(…)`, heredocs, `bash -c`, xargs, cd/`git -C`, branch switches), 24 data-driven rules with tested examples, secret-path protection, policy self-protection, read-only agent enforcement, ship-session push exemption, tighten-only repo overrides (`allow_loosen` for humans), redacted decision log, `sir policy explain|show|log|suggest-settings`, `sir ship marker`, generated `docs/policy-reference.md`.
- M2 execute & verify: `/sir:do` (plan gate, read-only survey, one batched question round, size check, sync pre-flight, worktree isolation, bounded repair loop, receipt, resume from checkpoints, multi-task mode), `/sir:verify` (enumerate gates → one verifier per AC → refuter per PASS → orchestrator adjudication → recorded verdicts), agents `surveyor`/`implementer`/`ac-verifier`/`ac-refuter`, checks runner with full logs + trimmed summaries, change receipts with PR evidence block, Stop done-gate and SubagentStop return-schema hooks, `scripts/e2e.js` real-session runner for eval cases.
- M1 state & context: `/sir:init` (stack detection for node/python/rust/go/jvm/ruby/.net/elixir/php + Makefile/justfile, idempotent scaffold, on-disk verify), `/sir:task` (contract interview, falsifiability lint, locked id allocation, readiness ranking), `bin/sir.js` CLI, state-spine SessionStart hook (startup/resume/clear/compact), context monitor PostToolUse hook, optional statusline, lessons keyed by path glob, git-less repo discovery fallback, eval suite scaffolding (init-node, task-add).
- M0 skeleton: plugin and marketplace manifests, directory layout, zero-dependency YAML-subset parser and JSON Schema validator, data-contract schemas (config, policy, task, acs, finding, coverage, receipt, trace, agent returns), self-lint, test runner, CI.
