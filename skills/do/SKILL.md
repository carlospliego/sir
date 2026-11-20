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
- `sir task show <ID> --session ${CLAUDE_SESSION_ID}`. If `run_state.step` exists and is not `done`, say where it stopped and ask once: **resume from `<step>`** (recommended) or restart.
- If `session.fresh_advised` is true, say in one line that this session already holds `session.context_tokens` tokens, which every turn of the task re-reads, and that `/clear` then `/sir:do <ID>` runs it cheaper. Under /sir:yolo (`sir build status` reports `yolo`) skip it: the stage already runs in a fresh session, and a `/clear` would end the run. Then go on; it is not a question.

## Step 1 — Contract gate (plan mode)
Run `sir task validate <ID>`.
- **No contract or lint errors → plan mode.** Interview one question at a time exactly as [/sir:task add](../task/SKILL.md) does (Goal → Inputs → Constraints → ACs → Plan), then write the contract with the Write tool to `.sir/runs/input/<ID>.json` and run `sir task write <ID> --json .sir/runs/input/<ID>.json` (`--replace` only after the user agrees to replace an existing draft). **Stop** after writing: show the contract and say "run `/sir:do <ID>` to execute". Execute in the same turn only if the user explicitly asked to plan *and* do.
- **Warnings** (possibly unfalsifiable ACs) → show them and ask once whether to tighten the ACs first.

> Model routing: pass each agent's model from `sir models route` (see [conventions](../_shared/conventions.md#model-routing)).

## Step 2 — Survey (read-only)
**Begin the task first:** `sir task begin <ID> --session ${CLAUDE_SESSION_ID}` claims it, makes it the active task and checkpoints `surveying`, in that order. If it returns `ok: false`, stop and report why from the step it `stopped_at`: on `claim`, `blocked_by` = dependencies not done yet (do them first — never work around it), `held_by`/`expires` = another live session holds it (do not work the task in parallel). If its `quick.eligible` is true (a local, short task: `quick.files` are the files its Inputs name), skip the surveyor and Step 3: read `quick.files` yourself, ask your own blocking questions as below, and go on to Step 4. Otherwise spawn one `sir:surveyor` agent with the full contract text, the repo root and, when `graph.enabled` is true, `graph.hot` (the files this repo's tasks change most). Validate: `sir return check surveyor --json '<output>'`. Record the files it says the task will change: `sir task state <ID> --json '{"files": [...]}'` (sir build parallel-stats compares them with what the task changed, which is how a project learns whether its tasks can safely run in parallel).
Ask **all** blocking `questions` (yours and any surveyor's) **once, as one numbered list** — checkpoint `awaiting-user` first. Record the answers in the contract (`sir task write <ID> --replace --json .sir/runs/input/<ID>.json` (the revised contract, written with the Write tool) with the updated Constraints/Plan) so they survive compaction.

## Step 3 — Size check
`sir estimate <ID> --json '{"files": <survey file count>}'`. If `recommend_split` is true, propose 2–5 sequential sub-tasks (each with its own ACs) and ask once: split (recommended) or proceed. Splitting = `sir task add` per sub-task with `depends_on` chaining, then do the first.

## Step 4 — Sync & isolate
1. `sir git preflight`. `behind` + `can_fast_forward` → `git pull --ff-only`. `diverged` or `fetch_failed` → warn and ask before continuing. `dirty_outside_sir` non-empty → ask: those changes will not be isolated. Untracked files outside the task (`untracked_outside_sir`) are left alone without asking.
2. Isolate on an explicit base (EnterWorktree with a `name` branches from `origin/<default>`, not from the HEAD this task builds on). `<id>` = the task id lowercased.
   - Record the base first: `git rev-parse HEAD` in the main checkout → `<base>` (the full sha).
   - Create the worktree on it: `git worktree add .claude/worktrees/<id> -b worktree-<id> <base>`, as its own Bash call with nothing before or after it (with the sandbox on, any other shape stays sandboxed and fails) [sandbox-own-call]. If `.claude/worktrees/<id>` already exists from an earlier run of this task, keep it (never recreate or reset it) and take `<base>` from `run_state.base_commit`.
   - Enter it with the **EnterWorktree** tool with `path` = the absolute path of `.claude/worktrees/<id>`; then `git rev-parse HEAD` must print `<base>` (otherwise stop and report). If EnterWorktree is unavailable, stay where you are and use that path for every file operation (`--cwd <path>` on sir commands).
3. Checkpoint with the facts: `sir task state <ID> --json '{"step": "implementing", "worktree": "<abs path>", "branch": "worktree-<id>", "base_commit": "<base>"}'`.

In a worktree, all work happens there; sir state (contract, todo, `.sir/`) is always written through the CLI, which targets the main checkout — never edit those files with Edit/Write. The one file you do write yourself is CLI input JSON, with the Write tool, inside the current worktree (`<worktree>/.sir/runs/input/<name>.json`; see [conventions](../_shared/conventions.md)).

## Step 5 — Implement
Do the work yourself, following the contract's Plan and Constraints and the surveyor's conventions. To find where something is defined or used, ask the code graph before grepping: `sir graph find <name> --cwd <dir>` or `sir graph file <path> --cwd <dir>`, and read what it points to.

**Existing tests are guarded.** In the task worktree the gate denies a change to a test that exists at the base commit, unless the contract lists it under `## Tests to change`, when the change could weaken it: an Edit, MultiEdit or Write that removes or changes an assertion or a test definition or adds a skip, any change to a test double, fixture or conftest, and any shell write, move or delete [existing-test-edit]. Adding tests to an existing file, rewriting imports and reworking other lines pass; new test files are always allowed. Change the code, not what the test checks; edit tests with Edit or Write, never from the shell. When the behavior an existing test checks truly has to change, run `sir task allow-test <ID> <path> --reason "<what changes and why the contract requires it>"`: it appends an acceptance criterion that the verifier and refuter judge like any other, and the task cannot pass until they do. Never reword an acceptance criterion: they are pinned when the task starts implementing, and `sir verify record` refuses changed ones.

Stay in scope: no adjacent changes; note them as follow-up tasks instead. If the contract turns out to be wrong or impossible, checkpoint `awaiting-user`, explain, and ask — do not quietly solve a different problem.
**A wrong pinned criterion** (a value, date or quote the spec, plan or code contradicts), outside [/sir:yolo](../yolo/SKILL.md): propose the correction, never edit the contract. Write `{"index": <n>, "text": "<the corrected criterion>", "reason": "<what was wrong, citing the spec, plan or code>"}` to `.sir/runs/input/amend-<ID>-<n>.json` and run `sir task amend <ID> --session ${CLAUDE_SESSION_ID} --propose --json .sir/runs/input/amend-<ID>-<n>.json` from the main thread. It runs amend's checks and changes nothing. Show the owner its `tell_owner` text: the one `owner_command` to type in Claude Code (`! node <sir.js> task repin <ID> --accept`; the `!` prefix runs it outside your tool calls) and the list of what it changes. Then checkpoint `awaiting-user` and wait. Never run `sir task repin` yourself: the gate denies it, with or without `--accept`, to every Claude session [owner-only]. A refusal (a judged criterion, an allow-test criterion, a third change) names what the owner does instead: relay it.
Then run the checks: `sir checks run all --task <ID> --cwd <dir>` (`all` = every configured check except `checks.setup`). Read the trimmed `summary`; open the `log` path only for detail, and fix failures before verifying.
A failing check is re-run at the task's base commit. A failure marked `pre_existing: true` fails there too, and every failure line of this run also appears in the base run; it was already failing, though that does not prove the task left it untouched: record it (it stays in `sir task state <ID>`; name it in the receipt's `decisions`), checkpoint `awaiting-user` and ask the user once what to do, and never start a repair attempt for it. `pre_existing: false` (the base passes, or this run has failure lines the base run lacks; the `note` names them) is yours to fix. `pre_existing: null` means the base could not be checked — treat it as an ordinary failure.
`checks.setup` is reserved: `all` leaves it out, and it runs once in the base worktree (for example to install dependencies) before failing checks are re-run there. Without it, a failure at the base gives `pre_existing: null`.

## Step 6 — Verify independently
Checkpoint `verifying` and follow [the AC verification procedure](../_shared/ac-verification.md) with `cwd` = the work directory.

## Step 7 — Repair loop (bounded)
Follow the [bounded repair procedure](../_shared/repair-loop.md) (cap, recording, pre-existing failures). Here an item is a failing AC: before each attempt checkpoint `repairing` with `"attempts": <n>`, then fix exactly what the evidence names, re-run the checks, and re-verify **only the failing ACs** (`--partial`).
A check failure with `pre_existing: true` never counts as a repair attempt (Step 5 covers it).
When an item exhausts the cap → write the [exhaustion report](../_shared/exhaustion-report.md) and stop. UNCLEAR at any point → stop and ask.

## Step 8 — Receipt & mark done
Only when `sir verify record` reports `all_pass: true`:
1. Write the receipt input with the Write tool to `.sir/runs/input/receipt-<id>.json`: `{"decisions": [...], "human_corrections": [...], "context_sources": [<files you relied on>]}`.
2. `sir task finish <ID> --session ${CLAUDE_SESSION_ID}`: it marks the task done, checkpoints `done`, clears the active task and releases the lease, in that order, and refuses a task whose last verification is not all PASS. With `--json .sir/runs/input/receipt-<id>.json` it writes the receipt first (`sir receipt write`). It stops at the first step that fails (`stopped_at`) and is safe to run again.
3. In a worktree: leave it with **ExitWorktree** using `keep` (never discard work).

## Step 9 — Hand off
```
**<ID> — <title>** ✓ verified (<n>/<n> ACs)
Changed: <files>   Where: <worktree path>
Checks: <name> ✓ …   Receipt: .sir/runs/receipts/<ID>.json
Next: /sir:review (optional) → /sir:ship
```
Before the next task, recommend `/clear`: a task run in a fresh session re-reads less context on every turn.
Then **wait**.

## Guardrails
- **Never push, stash, or merge**, and never commit — that is `/sir:ship` (in build mode, `sir task commit` and `sir build integrate` do both for the task).
- **Never judge your own work**: never check an AC box by hand, never add `enumerate:` lines, never skip verification.
- **Never exceed the repair cap**; never report a task done without `all_pass: true` from `sir verify record`.
- **Never edit outside the task's scope** — file each follow-up with a draft contract so `/sir:do next` can pick it up: write `{"title", "goal", "inputs" (where you saw it), "acceptance_criteria": [at least one falsifiable acceptance criterion]}` to `.sir/runs/input/followup-<n>.json` and run `sir task add --json .sir/runs/input/followup-<n>.json`; fix any lint errors it reports (never `--force`). Name the new ids in the hand-off.
- **Checkpoint before asking the user anything** (`awaiting-user`) and before every step.

## Build mode
When [/sir:build](../build/SKILL.md) runs this stage, the task id is given (`detail` from `sir build status`). Never ask the user anything and never wait. These override the named steps; the rest runs as written.
- **Every step runs, however small the task, and build mode never takes the quick path** (Step 2 surveys even when `quick.eligible` is true). Build mode changes how questions are answered, never which steps run: the Step 2 survey spawns its `sir:surveyor` agent, and Step 4 enters the worktree with the **EnterWorktree** tool (`path`). Working in it with `cd` or `--cwd` is only for when EnterWorktree does not exist in this session; choosing it to save time is skipping a step.
- **Recommendations are answers.** Wherever a step would ask (Step 0 resume → resume; Step 1 warnings → proceed; Step 2 questions; Step 3 size check → proceed), take the recommended answer and record it: write `{"stage": "do", "question", "answer", "why"}` to `.sir/runs/input/assume-<n>.json` (inside the current worktree in a worktree session) and run `sir build assume <slug> --json .sir/runs/input/assume-<n>.json`. Still record Step 2 answers in the contract.
- **Stopping the build** from this stage: checkpoint `blocked` with the reason as `note`, `sir task release <ID> --session ${CLAUDE_SESSION_ID}`, leave a worktree session with **ExitWorktree** with `keep`, then `sir build stop <slug> --reason "<ID>: <reason>" --stage do` and return to the build loop.
- **No recommendation → stop the build.** A question with no sensible recommendation (reason: the question); a contract that fails `sir task validate` (Step 1) or turns out wrong or impossible (Step 5; reason: `contract wrong: <why>`). Outside /sir:yolo, a wrong pinned criterion is first proposed with `sir task amend <ID> --session ${CLAUDE_SESSION_ID} --propose --json <file>` (Step 5), and the stop reason ends with the `owner_command` it printed, so the owner accepts with one command and resumes.
- **Under [/sir:yolo](../yolo/SKILL.md)** (`sir build status` reports `yolo`), make your own recommendation instead of stopping for either:
  - **A question with no clear recommendation:** take the answer the spec, plan and code support best, and when they do not decide it, the one easiest to undo. Record it as above, with `why` starting `no clear recommendation:`.
  - **A wrong criterion:** when the contract is wrong only in what a pinned criterion says (a value, date or quote the spec, plan or code contradicts), correct it: write `{"index": <n>, "text": "<the corrected criterion>", "reason": "<what was wrong, citing the spec, plan or code>"}` to `.sir/runs/input/amend-<ID>-<n>.json` and run `sir task amend <ID> --session ${CLAUDE_SESSION_ID} --json .sir/runs/input/amend-<ID>-<n>.json`. It rewrites the criterion and its pin and lists the change in the PR's assumptions. Change only what is wrong, never what the task must do, then go on. It refuses a criterion a verifier or refuter has judged, an allow-test criterion, and a third amendment of a task. A refusal, or a contract wrong beyond its criteria (an impossible task, a wrong goal), still stops the build.
- **Step 4:** the build branch has no upstream yet, so there is nothing to pull. `dirty_outside_sir` non-empty stops the build.
- **Step 5:** a `pre_existing: true` failure follows `build.on_pre_existing` (`sir config get build.on_pre_existing`): `continue` records it as an assumption and goes on; `stop` stops the build.
- **Step 7:** when an item exhausts the cap, write the exhaustion report, then stop the build instead of asking (reason: `AC<n> exhausted`). UNCLEAR stops the build the same way.
- **Step 8** (only with `all_pass: true`): run `sir task finish <ID> --session ${CLAUDE_SESSION_ID} --json <receipt input> --commit --cwd <worktree>`: after the receipt it runs `sir task commit <ID> --cwd <worktree>`, which commits the task's changes, everything but sir state, as `<ID>: <title>` on its worktree branch; never commit with git yourself. After item 3 (leave the worktree with **ExitWorktree** with `keep`), back in the main checkout, run `sir build integrate <slug> <ID>`: it fast-forwards `build/<slug>` to that commit. A refusal stops the build with its reason. If the branch had moved, it cherry-picks instead and returns `reverify: true`: re-verify the task on the build branch as [a batch's step 8](#a-batch) says, then `sir build reverify <slug> <ID>` (`requeued: true` is not a stop).
- **Step 9:** print the hand-off, do not wait, and return to the build loop.

### A batch
When `sir build status` returns a `batch` of more than one task (`build.parallel` above 1), run them together. Each task still gets every step above. Only the ones this section names run differently: work fans out to agents, and you keep the survey answers, verification, repair decisions, commits and integration. A batch of one runs exactly as above.
1. **Claim and survey.** `sir task claim <ID> --session ${CLAUDE_SESSION_ID}` for every task; a refused claim drops that task from this batch (it comes back in a later one). `sir task active <first ID> --session ${CLAUDE_SESSION_ID}` once: it stays on the batch's first task until the batch ends, so the done-gate waits on every agent you start for the batch. Checkpoint each task `surveying`. Then spawn one `sir:surveyor` per task, all in one message, and validate each return with `sir return check surveyor`. Record each survey's files in run state (`sir task state <ID> --json '{"files": [...]}'`), and answer its questions with recommendations as above (Steps 0–3). Then `sir build batch-check <slug> <ID…>` (the batch's ids, in batch order): only `keep` runs now. For each id in `defer` (its survey found a file another task touches), `sir task release <ID> --session ${CLAUDE_SESSION_ID}`: it comes back in a later batch, its survey kept.
2. **Isolate at the tip.** Record `<tip>` = `git rev-parse HEAD` in the main checkout, which is on the tip of `build/<slug>`. For each task, `git worktree add .claude/worktrees/<id> -b worktree-<id> <tip>` as its own Bash call [sandbox-own-call] (keep one that exists from an earlier run), then checkpoint `implementing` with its `worktree`, `branch` and `base_commit` (`<tip>`). Do not use EnterWorktree: you stay in the main checkout and pass each worktree's absolute path.
3. **Implement.** Spawn one `sir:implementer` per task, all in one message (model and effort from `sir models route`). Give each its full contract, its survey, its worktree's absolute path, and the command `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" checks run all --task <ID> --cwd <worktree>`. Validate each return with `sir return check implementer`. `status: "blocked"` stops the build: the contract is wrong (`contract wrong: <blocked_reason>`).
4. **Check.** Run `sir checks run all --task <ID> --cwd <worktree>` yourself for each task, as Step 5 does (a `pre_existing: true` failure follows `build.on_pre_existing`).
5. **Verify.** Follow [the AC verification procedure](../_shared/ac-verification.md) for every task with `cwd` = its worktree: the verifiers for all the tasks' ACs in one message, then the refuters for all the PASS verdicts in one message. Then record each task's verdicts.
6. **Repair.** A failing AC goes back to that task's implementer: send it the evidence (SendMessage to the same agent when it exists, or a new `sir:implementer` with the evidence), then re-run its checks and re-verify only the failing ACs. The [bounded repair procedure](../_shared/repair-loop.md) applies per task, with `verify.repair_cap` per AC. A task that exhausts it stops the build as in Step 7. Let the other tasks in flight finish first and commit them, but integrate nothing after the stop.
7. **Commit.** For each verified task, `sir task finish <ID> --session ${CLAUDE_SESSION_ID} --json <receipt input> --commit --cwd <worktree> --keep-active`: the receipt, `sir task commit`, `sir task done`, checkpoint `done` and the release, in that order, leaving the batch's active task alone.
8. **Integrate in dependency order** (the order of `batch`): `sir build integrate <slug> <ID>` for each. A later task is cherry-picked, then the checks run on the build branch. `requeued: true` is not a stop: the branch is restored, and the task runs again alone from the new tip in a later batch. Go on with the next task. Any other refusal stops the build with its reason (a second failure for the same task already stopped it).
   - **`reverify: true`** (a clean pick): its criteria were verified without the tasks now under it, so before the next task integrates, verify them again on the build branch. Follow [the AC verification procedure](../_shared/ac-verification.md) for that task with `cwd` = the main checkout (`reverify.cwd` in `sir build status`), record with `sir verify record <ID> --from-log`, then `sir build reverify <slug> <ID>`. `integrated: true` → go on. `requeued: true` → the pick is undone and the task runs again alone later; go on. A run that resumes with `reverify` set in `sir build status` starts here, for that task.
9. `sir task active --clear` once the batch is integrated. Print one hand-off block per task, then return to the build loop.
