# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: SemVer.

## [Unreleased]

### Added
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
