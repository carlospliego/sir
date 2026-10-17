# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: SemVer.

## [Unreleased]

### Added
- M3 control & trust: PreToolUse policy gate (never returns allow; warn → enforce), shell parser (compound commands, `$(…)`, heredocs, `bash -c`, xargs, cd/`git -C`, branch switches), 24 data-driven rules with tested examples, secret-path protection, policy self-protection, read-only agent enforcement, ship-session push exemption, tighten-only repo overrides (`allow_loosen` for humans), redacted decision log, `sir policy explain|show|log|suggest-settings`, `sir ship marker`, generated `docs/policy-reference.md`.
- M2 execute & verify: `/sir:do` (plan gate, read-only survey, one batched question round, size check, sync pre-flight, worktree isolation, bounded repair loop, receipt, resume from checkpoints, multi-task mode), `/sir:verify` (enumerate gates → one verifier per AC → refuter per PASS → orchestrator adjudication → recorded verdicts), agents `surveyor`/`implementer`/`ac-verifier`/`ac-refuter`, checks runner with full logs + trimmed summaries, change receipts with PR evidence block, Stop done-gate and SubagentStop return-schema hooks, `scripts/e2e.js` real-session runner for eval cases.
- M1 state & context: `/sir:init` (stack detection for node/python/rust/go/jvm/ruby/.net/elixir/php + Makefile/justfile, idempotent scaffold, on-disk verify), `/sir:task` (contract interview, falsifiability lint, locked id allocation, readiness ranking), `bin/sir.js` CLI, state-spine SessionStart hook (startup/resume/clear/compact), context monitor PostToolUse hook, optional statusline, lessons keyed by path glob, git-less repo discovery fallback, eval suite scaffolding (init-node, task-add).
- M0 skeleton: plugin and marketplace manifests, directory layout, zero-dependency YAML-subset parser and JSON Schema validator, data-contract schemas (config, policy, task, acs, finding, coverage, receipt, trace, agent returns), self-lint, test runner, CI.
