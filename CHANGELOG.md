# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: SemVer.

## [Unreleased]

### Fixed
- `sir ship prepare` added a second `### Shipped tasks` heading when the changelog section already had one. It now appends to the one list, never repeats a task id already listed, and folds duplicate headings left by earlier ships into one.
- The PR body from `sir ship prepare` quoted the latest report of every review profile, so a PR could carry an older PR's verdict. `sir review init` now records the branch and HEAD commit in the run's `run.json` (and an otherwise identical run at another commit is no longer reused), and the PR body quotes, per profile, the newest finished review whose head commit is reachable from the ship branch HEAD and not from the default branch. Runs without a recorded head are left out.
- `sir ship prepare` could not be re-run on its own ship branch to add a task finished after the first prepare: `sir ship plan` blocked on the changelog and version files that prepare had staged, and a semver ship would have bumped a second time. With a saved `plan.json` for the branch, plan treats those files as the ship's own (`reprepare: true`, `prepared_tasks`), and prepare keeps the saved version, merges and archives the new tasks, adds them to the one changelog list and rewrites `plan.json` and `pr-body.md` with every task, old and new.
- An untracked file outside sir state (a scratch `notes.md`) blocked `sir ship plan`, though prepare never stages untracked files. `sir git preflight` now lists untracked files outside sir state in `untracked_outside_sir`, and `dirty_outside_sir` holds tracked changes only. In `sir ship plan` untracked files are a warning, `sir ship verify`'s clean-tree check names them without failing, `sir fix apply` no longer refuses them (it commits only the files it changes), and `/sir:do` leaves them alone without asking.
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
- `sir ship ready --pr N [--wait] [--interval S] [--timeout S]`: is the open PR ready to merge? Exit 0 ready (every check passed, no conflict, not behind, PR head = local HEAD; or the PR is merged), 1 not ready (`reasons`: `failing_check` with a `log_tail`, `conflict`, `behind`, `head_mismatch`, `closed`), 2 usage error, 3 checks still running, 4 the PR cannot be read (gh missing, not authenticated, no such PR). `--wait` polls (default every 30 s, at most 1800 s). `/sir:ship` now waits for green CI after opening the PR and repairs failing checks within `verify.repair_cap`.
- `sir ship commit --paths a,b` (or `"paths": [...]` in `--json`) stages and commits exactly the named literal files: globs, leading-`:` pathspec magic, `.sir/runs/` and paths outside the repo are refused, and named files with no changes commit nothing (`committed: false`). A bad paths list is a usage error (exit 2).
- `sir checks run <name> --task <ID>`: a failing check is re-run at the task's base commit in a throwaway worktree and marked `pre_existing` (`true` it fails there too, `false` it passes there, `null` the base could not be checked or `checks.setup` is not set, with a `note`), with a `base` record (`result`, `cached`, `log`, `setup`). Run state and receipts keep both fields. `checks.setup` is a reserved check name: it prepares that base worktree (install dependencies), and `checks run all` skips it.
- `SIR_HOOK_STDIN_MS` (default `3000`): how many milliseconds a hook waits for its input to close. On a timeout the gate denies the call; other events still use the payload received so far.
- `sir ship ready` marks each failing check `pre_existing`: `true` when the same check also failed on the PR's base commit, `false` when it passed there, `null` when the base had no such check or could not be read (with a note). `/sir:ship` never repairs a `pre_existing: true` failure.
- `sir ship repair --branch B [--status]` records one CI repair attempt before it is made (`.sir/runs/ship/<branch>/repairs.jsonl`), from the last `sir ship ready` result (now kept in `ready.json`), and returns the checks to repair. It refuses (exit 1, nothing recorded) past `verify.repair_cap`, when every failing check is `pre_existing: true`, for any reason other than failing checks, and for a `ship ready` result that is for another HEAD or already used. `/sir:ship` counted its attempts only in the conversation.
- `sir ship plan --no-bump` and `sir ship prepare --no-bump` keep the current version: no version file is rewritten and the changelog entries stay under `[Unreleased]` (it cannot be combined with `--version`; that is a usage error, exit 2). The saved `.sir/runs/ship/<branch>/plan.json` records `version: null` and `held_version`. `/sir:ship` offers patch, minor, major or keeping the current version in its plan step. Holding the version no longer means switching `versioning.scheme` to `none` and back.
- With no new version, `sir ship verify` checks that every version file still holds the current version (`<file> = <version> (unchanged)`), so `sir ship shipped`'s "version strings consistent" predicate has real checks. Its detail says "versioning off" only when the scheme is `none` and there are no version files, and the predicate fails when no ship plan was recorded.
- An end-to-end suite in `test/e2e/`, run by `npm test` and CI. `lifecycle.test.js` takes one feature from spec to a shipped PR through the real CLI and the real hook dispatcher, fed the JSON Claude Code sends. `contracts.test.js` checks that skills, agents, hooks and the code they call still agree: CLI commands that exist, permission rules that match the commands skills run, hook output Claude Code accepts, and agents named consistently across schemas, routing and policy.
- A live hands-off case, `hands-off-auto` (`npm run e2e:hands-off`): plan → do in one headless session in auto mode, with only the permissions sir's skills grant. The e2e runner takes a per-case `permission_mode` and a `no_denials` grader; until now every live case pre-approved all tools, which hid permission bugs.
- `npm run pr-check`: run before opening a PR. It runs everything CI runs (lint, unit and e2e tests, plugin validation, eval scaffolds) plus the live `hands-off-auto` case, which CI cannot run.

### Changed
- The policy gate fails closed in every mode, warn included: a gate error (or `lib/policy` failing to load) denies every tool outside the read-only set, and unreadable hook input (empty, unparseable, no `tool_name`, or a `SIR_HOOK_STDIN_MS` timeout) denies every call. Each deny is logged as class `gate-error`; `SIR_POLICY=off` turns it off. Before, a gate error let the call through.
- `/sir:do` runs one task at a time: `/sir:do <ID>` or `/sir:do next`, in the session itself, in one worktree.
- `sir ship ready` reads the PR, its checks and its CI logs through `lib/github.js`, the one GitHub client, like `ship pr` and `ship shipped`: REST first (`gh api repos/<owner>/<repo>/pulls/<n>`, `commits/<sha>/check-runs` and `commits/<sha>/status` when origin is a github.com URL), with `gh pr view` and `gh pr checks` as the fallback, so its 30 s polls no longer spend the GraphQL quota. Logs come from `gh run view --log-failed` (the Actions REST API); review threads stay on GraphQL, the only API that says whether a thread is resolved. `lib/ship.js` no longer spawns gh itself.
- The bounded repair procedure (cap, recording each attempt through the CLI, pre-existing failures, what to do when the cap is used up) lives in one place, `skills/_shared/repair-loop.md`, which `/sir:do` and `/sir:ship` both follow; it was restated in both skills and had drifted.
- `/sir:do`, `/sir:init`, `/sir:plan` and `/sir:retro` list `Write` and `Edit` in `allowed-tools`, so their file writes no longer wait on the session's permission mode (no edit prompt per file in default mode). Lint classifies every skill as writing with Claude's tools or only through the sir CLI, and checks its `allowed-tools` match.

### Removed
- Multi-task `/sir:do`: `/sir:do A B C` and `/sir:do next N` (one worktree agent per task) are gone; the argument is `ID | next`.
- The `sir:implementer` agent, and with it `sir return check implementer`, which now fails with `unknown agent "implementer"`. `/sir:do` does the work itself.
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
