---
name: do
description: Execute a sir task end to end. Plans it first if no valid contract exists; otherwise surveys, asks blocking questions once, works in an isolated git worktree, makes the change, runs the configured checks and independent verification of every acceptance criterion, repairs within a capped number of attempts, writes a change receipt, and marks the task done. Never commits or pushes. Resumes interrupted runs. Use when the user says "do", "work on", "implement", "start", or "pick up" a task id, or "do the next task".
argument-hint: "<ID> [<ID>...] | next [N]"
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git status*), Bash(git diff*), Bash(git log*), Bash(git fetch*), Bash(git pull --ff-only*), Bash(git worktree*), Bash(git rev-parse*)
---

# /sir:do — execute a task contract

The contract (`work/tasks/<ID>.md`) is the definition of done. You make the change; **independent agents judge** it. You never push — `/sir:ship` does.

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.
**Checkpoint after every step** with `sir task state <ID> --json '{"step": "<step>"}'` so an interrupted run can resume and the stop gate knows where you are.

## Step 0 — Resolve the task(s)
- `next [N]`: run `sir task next N --session ${CLAUDE_SESSION_ID}`, take `pick` (tasks leased by other sessions are excluded). If nothing is ready, show `needs_plan`/`blocked` and stop.
- Several ids: go to [Multi-task mode](#multi-task-mode).
- `sir task show <ID>`. If `run_state.step` exists and is not `done`, say where it stopped and ask once: **resume from `<step>`** (recommended) or restart.

## Step 1 — Contract gate (plan mode)
Run `sir task validate <ID>`.
- **No contract or lint errors → plan mode.** Interview one question at a time exactly as [/sir:task add](../task/SKILL.md) does (Goal → Inputs → Constraints → ACs → Plan), then write the contract with the Write tool to `.sir/runs/input/<ID>.json` and run `sir task write <ID> --json .sir/runs/input/<ID>.json` (`--replace` only after the user agrees to replace an existing draft). **Stop** after writing: show the contract and say "run `/sir:do <ID>` to execute". Execute in the same turn only if the user explicitly asked to plan *and* do.
- **Warnings** (possibly unfalsifiable ACs) → show them and ask once whether to tighten the ACs first.

> Model routing: pass each agent's model from `sir models route` (see [conventions](../_shared/conventions.md#model-routing)).

## Step 2 — Survey (read-only)
**Claim the task first:** `sir task claim <ID> --session ${CLAUDE_SESSION_ID}`. If it returns `ok: false`, stop and report why: `blocked_by` = dependencies not done yet (do them first — never work around it), `held_by`/`expires` = another live session holds it (do not work the task in parallel). Then `sir task active <ID> --session ${CLAUDE_SESSION_ID}` and checkpoint `surveying`. Spawn one `sir:surveyor` agent with the full contract text and the repo root. Validate: `sir return check surveyor --json '<output>'`.
Ask **all** blocking `questions` (yours and the surveyor's) **once, as one numbered list** — checkpoint `awaiting-user` first. Record the answers in the contract (`sir task write <ID> --replace --json .sir/runs/input/<ID>.json` (the revised contract, written with the Write tool) with the updated Constraints/Plan) so they survive compaction.

## Step 3 — Size check
`sir estimate <ID> --json '{"files": <survey file count>}'`. If `recommend_split` is true, propose 2–5 sequential sub-tasks (each with its own ACs) and ask once: split (recommended) or proceed. Splitting = `sir task add` per sub-task with `depends_on` chaining, then do the first.

## Step 4 — Sync & isolate
1. `sir git preflight`. `behind` + `can_fast_forward` → `git pull --ff-only`. `diverged` or `fetch_failed` → warn and ask before continuing. `dirty_outside_sir` non-empty → ask: those changes will not be isolated.
2. Isolate: use the **EnterWorktree** tool with name `<id lowercased>` (if unavailable: `git worktree add .claude/worktrees/<id> -b sir/<id>` and use that path for every file operation).
3. Checkpoint with the facts: `sir task state <ID> --json '{"step": "implementing", "worktree": "<abs path>", "branch": "<branch>", "base_commit": "<HEAD sha>"}'`.

In a worktree, all work happens there; sir state (contract, todo, `.sir/`) is always written through the CLI, which targets the main checkout — never edit those files with Edit/Write.

## Step 5 — Implement
Do the work yourself, following the contract's Plan and Constraints and the surveyor's conventions.

Stay in scope: no adjacent changes; note them as follow-up tasks instead. If the contract turns out to be wrong or impossible, checkpoint `awaiting-user`, explain, and ask — do not quietly solve a different problem.
Then run the checks: `sir checks run all --task <ID> --cwd <dir>` (`all` = every configured check). Read the trimmed `summary`; open the `log` path only for detail, and fix failures before verifying.
A failure marked `pre_existing: true` also fails at the task's base commit, so the task did not cause it: record it (it stays in `sir task state <ID>`; name it in the receipt's `decisions`), checkpoint `awaiting-user` and ask the user once what to do, and never start a repair attempt for it. `pre_existing: null` means the base could not be checked — treat it as an ordinary failure.

## Step 6 — Verify independently
Checkpoint `verifying` and follow [the AC verification procedure](../_shared/ac-verification.md) with `cwd` = the work directory.

## Step 7 — Repair loop (bounded)
For each failing AC: checkpoint `repairing` with `"attempts": <n>`, fix exactly what the evidence names, re-run the checks, then re-verify **only the failing ACs** (`"partial": true`). The cap is `verify.repair_cap` (`sir config get verify.repair_cap`, default 3) attempts per item.
A check failure with `pre_existing: true` never counts as a repair attempt (Step 5 covers it).
When an item exhausts the cap → write the [exhaustion report](../_shared/exhaustion-report.md) and stop. UNCLEAR at any point → stop and ask.

## Step 8 — Receipt & mark done
Only when `sir verify record` reports `all_pass: true`:
1. `sir receipt write <ID> --json '{"decisions": [...], "human_corrections": [...], "context_sources": [<files you relied on>]}'`.
2. `sir task done <ID>`, checkpoint `done`, `sir task active --clear`, `sir task release <ID> --session ${CLAUDE_SESSION_ID}`.
3. In a worktree: leave it with **ExitWorktree** using `keep` (never discard work).

## Step 9 — Hand off
```
**<ID> — <title>** ✓ verified (<n>/<n> ACs)
Changed: <files>   Where: <worktree path>
Checks: <name> ✓ …   Receipt: .sir/runs/receipts/<ID>.json
Next: /sir:review (optional) → /sir:ship
```
Then **wait**.

## Multi-task mode
For `do A B C` (all must pass Step 1 already; plan any that do not, first):
1. Claim every id first (`sir task claim <ID> --session ${CLAUDE_SESSION_ID}`); skip and report any held by another session. Check overlap: if two tasks' contracts name the same files, run those sequentially.
2. For the independent set, spawn one `sir:implementer` agent per id **in a single message** (they run in isolated worktrees). Give each its contract text, the surveyor-equivalent context you have, and the exact `sir checks run` command. Validate each return with `sir return check implementer`.
3. Only you (the orchestrator) write shared state: checkpoint each id, then verify and repair each id (Steps 6–7), then Step 8 per id.
4. Report one hand-off block per id, plus any blocked ones with their reasons.

## Guardrails
- **Never push, stash, or merge**, and never commit — that is `/sir:ship`.
- **Never judge your own work**: never check an AC box by hand, never add `enumerate:` lines, never skip verification.
- **Never exceed the repair cap**; never report a task done without `all_pass: true` from `sir verify record`.
- **Never edit outside the task's scope** — open follow-ups with `sir task add --title "..."`.
- **Checkpoint before asking the user anything** (`awaiting-user`) and before every step.
