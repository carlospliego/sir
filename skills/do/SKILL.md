---
name: do
description: Execute a sir task end to end. Plans it first if no valid contract exists; otherwise surveys, asks blocking questions once, works in isolation (a git worktree, or the kit's work branch), produces the change (itself or through the kit's producer agent), runs the kit's task gate (checks, independent verification of every acceptance criterion, review, gate steps), repairs within a capped number of attempts, writes a change receipt, and marks the task done. Never pushes; commits only the kit's gate checkpoints on a non-default branch. Resumes interrupted runs. Use when the user says "do", "work on", "implement", "write", "draft", "start", or "pick up" a task id, or "do the next task".
argument-hint: "<ID> [<ID>...] | next [N]"
allowed-tools: Read, Glob, Grep, Bash(node *sir.js *), Bash(git status*), Bash(git diff*), Bash(git log*), Bash(git fetch*), Bash(git pull --ff-only*), Bash(git worktree*), Bash(git rev-parse*)
---

# /sir:do — execute a task contract

The contract (`work/tasks/<ID>.md`) is the definition of done. The work is produced by you or by the kit's producer agent; **independent agents judge**. You never push — `/sir:ship` does.

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.
**Checkpoint after every step** with `sir task state <ID> --json '{"step": "<step>"}'` so an interrupted run can resume and the stop gate knows where you are.

**Read the kit first:** `sir kit show` → `producer` (who produces the work, and where), and `sir kit gate task` → the task gate (which checks, whether to verify, which review profile, which extra steps, what to checkpoint). Everything below follows those two answers; never assume a domain.

## Step 0 — Resolve the task(s)
- `next [N]`: run `sir task next N --session ${CLAUDE_SESSION_ID}`, take `pick` (tasks leased by other sessions are excluded). If nothing is ready, show `needs_plan`/`blocked` and stop.
- Several ids: go to [Multi-task mode](#multi-task-mode).
- `sir task show <ID>`. If `run_state.step` exists and is not `done`, say where it stopped and ask once: **resume from `<step>`** (recommended) or restart — unless the caller (e.g. a kit's write loop) said to resume without asking.

## Step 1 — Contract gate (plan mode)
Run `sir task validate <ID>`.
- **No contract or lint errors → plan mode.** Interview one question at a time exactly as [/sir:task add](../task/SKILL.md) does (Goal → Inputs → Constraints → ACs → Plan), then `sir task write <ID> --json -` (`--replace` only after the user agrees to replace an existing draft). **Stop** after writing: show the contract and say "run `/sir:do <ID>` to execute". Execute in the same turn only if the user explicitly asked to plan *and* do.
- **Warnings** (possibly unfalsifiable ACs) → show them and ask once whether to tighten the ACs first.

> Model routing: pass each agent's model from `sir models route` (see [conventions](../_shared/conventions.md#model-routing)).

## Step 2 — Survey (read-only)
**Claim the task first:** `sir task claim <ID> --session ${CLAUDE_SESSION_ID}`. If it returns `ok: false`, stop and report why: `blocked_by` = dependencies not done yet (do them first — never work around it), `held_by`/`expires` = another live session holds it (do not work the task in parallel). Then `sir task active <ID> --session ${CLAUDE_SESSION_ID}` and checkpoint `surveying`. Spawn one `sir:surveyor` agent with the full contract text and the repo root. Validate: `sir return check surveyor --json '<output>'`.
Ask **all** blocking `questions` (yours and the surveyor's) **once, as one numbered list** — checkpoint `awaiting-user` first. Record the answers in the contract (`sir task write <ID> --replace --json -` with the updated Constraints/Plan) so they survive compaction. A caller running unattended (a kit write loop) may tell you to skip questions the contract already answers.

## Step 3 — Size check
`sir estimate <ID> --json '{"files": <survey file count>}'`. If `recommend_split` is true, propose 2–5 sequential sub-tasks (each with its own ACs) and ask once: split (recommended) or proceed. Splitting = `sir task add` per sub-task with `depends_on` chaining, then do the first.

## Step 4 — Sync & isolate
1. `sir git preflight`. `behind` + `can_fast_forward` → `git pull --ff-only`. `diverged` or `fetch_failed` → warn and ask before continuing. `dirty_outside_sir` non-empty → ask: those changes will not be isolated.
2. Isolate, per `producer.isolation`:
   - **worktree** (default): use the **EnterWorktree** tool with name `<id lowercased>` (if unavailable: `git worktree add .claude/worktrees/<id> -b sir/<id>` and use that path for every file operation).
   - **branch**: `sir git work-branch` — switches to the kit's work branch (never the default branch) in the main checkout; work happens there, and each passed gate is checkpointed on it.
3. If `producer.scope_command` is set: `sir kit scope <ID>` (the policy gate then holds the producer agent to exactly those paths).
4. Checkpoint with the facts: `sir task state <ID> --json '{"step": "implementing", "worktree": "<abs path or main root>", "branch": "<branch>", "base_commit": "<HEAD sha>"}'`.

In a worktree, all work happens there; sir state (contract, todo, `.sir/`) is always written through the CLI, which targets the main checkout — never edit those files with Edit/Write.

## Step 5 — Produce
- **`producer.agent` is null:** do the work yourself, following the contract's Plan and Constraints and the surveyor's conventions.
- **`producer.agent` is set:** spawn that agent with the full contract text, the surveyor's context, the repo root, and the exact gate check commands it may self-check with (`sir checks run <names> --task <ID> --cwd <dir>`). You do not write the work yourself. Validate its return with `sir return check implementer --json '<output>'`; `status: "blocked"` → checkpoint `awaiting-user` and report.

Stay in scope: no adjacent changes; note them as follow-up tasks instead. If the contract turns out to be wrong or impossible, checkpoint `awaiting-user`, explain, and ask — do not quietly solve a different problem.
Then run the gate's checks: `sir checks run all --task <ID> --cwd <dir>` (`all` = the gate's check list). Read the trimmed `summary`; open the `log` path only for detail. Failures go back to whoever produced the work (you, or the producer agent with the failure summary).

## Step 6 — Verify independently
If the gate has `verify: true` (it does unless the kit says otherwise): checkpoint `verifying` and follow [the AC verification procedure](../_shared/ac-verification.md) with `cwd` = the work directory.

## Step 7 — Review and gate steps
1. **Review** — for each profile in the gate's `review` list: invoke the **Skill** tool `sir:review` with args `<profile> --task <ID> --yes` (documents profiles take `--paths <the task's write scope>` instead of `--task`). Findings in the report's `blocking` list (its `block_on` severities) fail the gate: they go to Step 8 like failing ACs, and the review runs again after the repair. Findings in its `revise` list that are not blocking (its `revise_on` severities) are repaired in the same Step 8 round and re-checked by the gate checks and verification, not by another review — an upheld finding is never left on the page because it was not blocking.
2. **Steps**, in order: for each `steps[]` entry, checkpoint `step:<id>`, read its `brief`, spawn its `agent` with the brief text, the contract, and the paths it names. Validate the JSON return. A step that reports conflicts or errors fails the gate (Step 8). If the step has `then_checks`, re-run those checks after it.
3. **Checkpoint commit** (if the gate has `checkpoint`): `sir git checkpoint <ID> --message "<title>"` — commits only the gate's paths, only on a non-default branch. This is the rollback point for the next task.

## Step 8 — Repair loop (bounded)
For each failing AC, blocking or `revise` finding, or failing step: checkpoint `repairing` with `"attempts": <n>`, have the producer (you, or the producer agent with the specific failures) fix exactly what the evidence names, re-run the gate checks, then re-verify **only the failing ACs** (`"partial": true`) and re-run only the failed review/step (a round with only `revise` findings re-runs no review). The cap is `verify.repair_cap` (`sir config get verify.repair_cap`, default 3) attempts per item.
When an item exhausts the cap → write the [exhaustion report](../_shared/exhaustion-report.md) and stop. UNCLEAR at any point → stop and ask.

## Step 9 — Receipt & mark done
Only when `sir verify record` reports `all_pass: true` and every review/step in the gate passed:
1. `sir receipt write <ID> --json '{"decisions": [...], "human_corrections": [...], "context_sources": [<files you relied on>]}'`.
2. `sir task done <ID>`, checkpoint `done`, `sir task active --clear`, `sir task release <ID> --session ${CLAUDE_SESSION_ID}`.
3. In a worktree: leave it with **ExitWorktree** using `keep` (never discard work).

## Step 10 — Hand off
```
**<ID> — <title>** ✓ verified (<n>/<n> ACs)
Changed: <files>   Where: <worktree path or work branch>
Checks: <name> ✓ …   Review: <profiles> ok   Steps: <ids> ✓   Receipt: .sir/runs/receipts/<ID>.json
Next: /sir:review (optional) → /sir:ship
```
Then **wait** — unless a caller (a kit's write loop) is driving the next task.

## Multi-task mode
For `do A B C` (all must pass Step 1 already; plan any that do not, first):
1. Claim every id first (`sir task claim <ID> --session ${CLAUDE_SESSION_ID}`); skip and report any held by another session. Check overlap: if two tasks' contracts name the same files, run those sequentially. A kit with `isolation: branch` runs tasks sequentially.
2. For the independent set, spawn one `producer.multi_agent` agent per id **in a single message** (they run in isolated worktrees). Give each its contract text, the surveyor-equivalent context you have, and the exact `sir checks run` command. Validate each return with `sir return check implementer`.
3. Only you (the orchestrator) write shared state: checkpoint each id, then run the gate for each id (Steps 6–8), then Step 9 per id.
4. Report one hand-off block per id, plus any blocked ones with their reasons.

## Guardrails
- **Never push, stash, or merge**, and never commit except `sir git checkpoint` when the kit's gate asks for it — the rest is `/sir:ship`.
- **Never judge your own work**: never check an AC box by hand, never add `enumerate:` lines, never skip a gate step or review the kit requires.
- **Never exceed the repair cap**; never report a task done without `all_pass: true` from `sir verify record` and every gate step passed.
- **Never edit outside the task's scope** — open follow-ups with `sir task add --title "..."`.
- **Checkpoint before asking the user anything** (`awaiting-user`) and before every step.
