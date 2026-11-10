---
name: metrics
description: Report sir's impact metrics for this repo - throughput, cycle times, first-pass verification rate, repairs per task, cost per accepted change, spec-to-plan time, review validation precision, repeat-incident rate, and policy friction - always as speed/quality pairs computed from sir's own records. Read-only. Use when the user asks how sir (or the team's agentic workflow) is doing, for KPIs, ROI, throughput, quality trends, or "is this working?".
argument-hint: "[--days N]"
allowed-tools: Read, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)
---

# /sir:metrics — paired KPIs from sir's records

Read-only. `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`. Follow [shared conventions](../_shared/conventions.md).

1. Run `sir metrics --md [--days N]` (default 90 days). It also writes `.sir/runs/metrics.md`.
2. Present the **pairs table first**. Never quote a speed number without its paired quality number ("Pair, don't isolate").
3. Interpret only what the numbers support, in at most 5 bullets: e.g. a low first-pass rate points at contracts and plans (Phase 2/3), not at the agent; a rising repeat-incident rate means lessons are not landing; many asks with few safety blocks suggests tuning the policy (`sir policy readiness`).
4. `—` means not enough data: say what would produce it (e.g. "ship a task with `/sir:ship` to get cycle time").
5. If a pair looks unhealthy, offer `/sir:retro` — do not start it unasked.
6. For one task, or when the user asks why a run was expensive, failed or stopped, run `sir diagnose <TASK-ID>` (or `sir diagnose --recent [N]` for a row per recent task): cost by agent and the main session's share, stages, gate denials in its window, repairs and non-PASS verdicts, with plain notes. Report its numbers and notes; do not add causes it did not compute.

## Guardrails
- **Never estimate or invent a metric**; report only what the CLI computed.
- **Never present a speed metric alone.**
