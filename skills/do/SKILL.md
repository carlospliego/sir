---
name: do
description: Execute a sir task end to end. Plans it first if no valid contract exists; otherwise surveys, asks blocking questions once, works in an isolated git worktree, makes the change, runs the configured checks and independent verification of every acceptance criterion, repairs within a capped number of attempts, writes a change receipt, and marks the task done. Never commits or pushes. Resumes interrupted runs. Use when the user says "do", "work on", "implement", "start", or "pick up" a task id, or "do the next task".
argument-hint: "ID | next"
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git status*), Bash(git diff*), Bash(git log*), Bash(git fetch*), Bash(git pull --ff-only*), Bash(git worktree*), Bash(git rev-parse*)
---

# /sir:do — execute a task contract

The contract (`work/tasks/<ID>.md`) is the definition of done. You make the change; **independent agents judge** it. You never push — `/sir:ship` does.

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.
**Checkpoint after every step** with `sir task state <ID> --json '{"step": "<step>"}'` so an interrupted run can resume and the stop gate knows where you are.

## Step 0 — Resolve the task
Tasks run one at a time: `/sir:do <ID>` works that task, `/sir:do next` works the next ready one.
- `next`: run `sir task next --session ${CLAUDE_SESSION_ID}` and take the first `pick` (tasks leased by other sessions are excluded). If nothing is ready, show `needs_plan`/`blocked` and stop.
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
1. `sir git preflight`. `behind` + `can_fast_forward` → `git pull --ff-only`. `diverged` or `fetch_failed` → warn and ask before continuing. `dirty_outside_sir` non-empty → ask: those changes will not be isolated. Untracked files outside the task (`untracked_outside_sir`) are left alone without asking.
2. Isolate on an explicit base (EnterWorktree with a `name` branches from `origin/<default>`, not from the HEAD this task builds on). `<id>` = the task id lowercased.
   - Record the base first: `git rev-parse HEAD` in the main checkout → `<base>` (the full sha).
   - Create the worktree on it: `git worktree add .claude/worktrees/<id> -b worktree-<id> <base>`. If `.claude/worktrees/<id>` already exists from an earlier run of this task, keep it (never recreate or reset it) and take `<base>` from `run_state.base_commit`.
   - Enter it with the **EnterWorktree** tool with `path` = the absolute path of `.claude/worktrees/<id>`; then `git rev-parse HEAD` must print `<base>` (otherwise stop and report). If EnterWorktree is unavailable, stay where you are and use that path for every file operation (`--cwd <path>` on sir commands).
3. Checkpoint with the facts: `sir task state <ID> --json '{"step": "implementing", "worktree": "<abs path>", "branch": "worktree-<id>", "base_commit": "<base>"}'`.

In a worktree, all work happens there; sir state (contract, todo, `.sir/`) is always written through the CLI, which targets the main checkout — never edit those files with Edit/Write. The one file you do write yourself is CLI input JSON, with the Write tool, inside the current worktree (`<worktree>/.sir/runs/input/<name>.json`; see [conventions](../_shared/conventions.md)).

## Step 5 — Implement
Do the work yourself, following the contract's Plan and Constraints and the surveyor's conventions.

Stay in scope: no adjacent changes; note them as follow-up tasks instead. If the contract turns out to be wrong or impossible, checkpoint `awaiting-user`, explain, and ask — do not quietly solve a different problem.
Then run the checks: `sir checks run all --task <ID> --cwd <dir>` (`all` = every configured check except `checks.setup`). Read the trimmed `summary`; open the `log` path only for detail, and fix failures before verifying.
A failing check is re-run at the task's base commit. A failure marked `pre_existing: true` fails there too, and every failure line of this run also appears in the base run; it was already failing, though that does not prove the task left it untouched: record it (it stays in `sir task state <ID>`; name it in the receipt's `decisions`), checkpoint `awaiting-user` and ask the user once what to do, and never start a repair attempt for it. `pre_existing: false` (the base passes, or this run has failure lines the base run lacks; the `note` names them) is yours to fix. `pre_existing: null` means the base could not be checked — treat it as an ordinary failure.
`checks.setup` is reserved: `all` leaves it out, and it runs once in the base worktree (for example to install dependencies) before failing checks are re-run there. Without it, a failure at the base gives `pre_existing: null`.

## Step 6 — Verify independently
Checkpoint `verifying` and follow [the AC verification procedure](../_shared/ac-verification.md) with `cwd` = the work directory.

## Step 7 — Repair loop (bounded)
Follow the [bounded repair procedure](../_shared/repair-loop.md) (cap, recording, pre-existing failures). Here an item is a failing AC: before each attempt checkpoint `repairing` with `"attempts": <n>`, then fix exactly what the evidence names, re-run the checks, and re-verify **only the failing ACs** (`"partial": true`).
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

## Guardrails
- **Never push, stash, or merge**, and never commit — that is `/sir:ship` (in build mode, `sir task commit` and `sir build integrate` do both for the task).
- **Never judge your own work**: never check an AC box by hand, never add `enumerate:` lines, never skip verification.
- **Never exceed the repair cap**; never report a task done without `all_pass: true` from `sir verify record`.
- **Never edit outside the task's scope** — file each follow-up with a draft contract so `/sir:do next` can pick it up: write `{"title", "goal", "inputs" (where you saw it), "acceptance_criteria": [at least one falsifiable acceptance criterion]}` to `.sir/runs/input/followup-<n>.json` and run `sir task add --json .sir/runs/input/followup-<n>.json`; fix any lint errors it reports (never `--force`). Name the new ids in the hand-off.
- **Checkpoint before asking the user anything** (`awaiting-user`) and before every step.

## Build mode
When [/sir:build](../build/SKILL.md) runs this stage, the task id is given (`detail` from `sir build status`). Never ask the user anything and never wait. These override the named steps; the rest runs as written.
- **Every step runs, however small the task.** Build mode changes how questions are answered, never which steps run: the Step 2 survey spawns its `sir:surveyor` agent, and Step 4 enters the worktree with the **EnterWorktree** tool (`path`). Working in it with `cd` or `--cwd` is only for when EnterWorktree does not exist in this session; choosing it to save time is skipping a step.
- **Recommendations are answers.** Wherever a step would ask (Step 0 resume → resume; Step 1 warnings → proceed; Step 2 questions; Step 3 size check → proceed), take the recommended answer and record it: write `{"stage": "do", "question", "answer", "why"}` to `.sir/runs/input/assume-<n>.json` (inside the current worktree in a worktree session) and run `sir build assume <slug> --json .sir/runs/input/assume-<n>.json`. Still record Step 2 answers in the contract.
- **Stopping the build** from this stage: checkpoint `blocked` with the reason as `note`, `sir task release <ID> --session ${CLAUDE_SESSION_ID}`, leave a worktree session with **ExitWorktree** with `keep`, then `sir build stop <slug> --reason "<ID>: <reason>" --stage do` and return to the build loop.
- **No recommendation → stop the build.** A question with no sensible recommendation (reason: the question); a contract that fails `sir task validate` (Step 1) or turns out wrong or impossible (Step 5; reason: `contract wrong: <why>`).
- **Step 4:** the build branch has no upstream yet, so there is nothing to pull. `dirty_outside_sir` non-empty stops the build.
- **Step 5:** a `pre_existing: true` failure follows `build.on_pre_existing` (`sir config get build.on_pre_existing`): `continue` records it as an assumption and goes on; `stop` stops the build.
- **Step 7:** when an item exhausts the cap, write the exhaustion report, then stop the build instead of asking (reason: `AC<n> exhausted`). UNCLEAR stops the build the same way.
- **Step 8** (only with `all_pass: true`): after the receipt (item 1), run `sir task commit <ID> --cwd <worktree>`: it commits the task's changes, everything but sir state, as `<ID>: <title>` on its worktree branch; never commit with git yourself. After item 3 (leave the worktree with **ExitWorktree** with `keep`), back in the main checkout, run `sir build integrate <slug> <ID>`: it fast-forwards `build/<slug>` to that commit. A refusal stops the build with its reason.
- **Step 9:** print the hand-off, do not wait, and return to the build loop.
