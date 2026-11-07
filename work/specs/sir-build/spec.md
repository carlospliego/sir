# Spec: `/sir:build`, from a brief to a green PR

Issue: https://github.com/carlospliego/sir/issues/18. The owner's design decisions are in the issue comment of 2026-11-07. Background: `work/briefs/dry-run-log.md`.

## Goal

`/sir:build <brief>` takes a brief to a green PR. It asks one round of questions and needs no other input unless a stop condition is hit. It is a **thin conductor**: it sequences the existing skills (plan, do, review, fix, ship) in a "build mode", and works out the next stage from files sir already writes. It has no new state machine of its own. The few new facts it needs live in one small state file.

## Decisions (owner, 2026-11-07)

1. **Commit per task.** `/sir:do` gets a build mode: each verified task is committed and fast-forwarded onto the build branch, so the next task builds on it.
2. **Assumptions** are recorded in `work/specs/<slug>/assumptions.md` (committed) and listed in the PR body. An assumption is any question the build answered itself with a recommendation.
3. **Automatic fixes.** After one review of the branch, findings at `build.fix_min` and above (default `medium`) are fixed with `/sir:fix --here`. Lower findings, and any fix that fails its red→green proof, are filed as tasks with draft contracts.
4. **Budget.** An optional cap (tool calls and/or tokens) is set in `.sir/config.yaml`. When it is exceeded, the build stops at the next stage boundary with a report, and `/sir:build` resumes later.

## Branch model

- `sir build start` switches the **main checkout** to a new branch `build/<slug>`, cut from its current HEAD.
- Each task runs in its own worktree, cut from the build branch HEAD: `/sir:do` Step 4 already cuts from the main checkout's HEAD, which is now the build branch.
- After verification, `sir task commit <ID>` commits the task in its worktree. `sir build integrate <slug> <ID>` then fast-forwards the build branch to it (`git merge --ff-only`). Tasks run one at a time, so the fast-forward always applies.
- Review, fix (`--here`) and ship all run on the build branch in the main checkout. `ship prepare` sees each task branch as already merged.
- The PR head is `build/<slug>`, and the owner merges it.

## State

`.sir/runs/build/<slug>/state.json` is machine state and is never committed:

```json
{ "slug": "x", "brief": "work/briefs/x.md", "branch": "build/x", "base": "<sha>", "started": "<iso>",
  "integrated": ["SIR-020"], "fixed": { "review_run": "…", "fixed": ["F-1"], "filed": ["SIR-022"] } | null,
  "shipped": { "pr": 21, "url": "…" } | null,
  "stopped": { "reason": "…", "stage": "do", "at": "<iso>" } | null }
```

`work/specs/<slug>/assumptions.md` is committed with the branch. It holds one entry per assumption: stage, question, answer, and why (the recommendation's reason).

## CLI (new: `lib/build.js`, `bin/commands/build.js`; zero dependencies)

All commands print JSON, as the other commands do. Exit codes: 0 ok, 1 refused or not ok, 2 usage.

- **`sir build start <slug> --brief <path>`**
  - Refuses: a slug that isn't kebab-case; a brief path that doesn't exist; tracked changes outside sir state in the main checkout.
  - Creates `build/<slug>` from the main checkout HEAD and switches to it.
  - Writes state with `base` = that HEAD.
  - Idempotent: when the state exists, it switches back to the build branch if needed and returns the existing state with `resumed: true`.
  - Refuses when the state's branch is checked out in another worktree.
- **`sir build status <slug>`** is read-only. It returns `{ next, detail, plan, tasks, review, budget, stopped, assumptions }`. `next` is the first of the following that applies:
  1. `stopped`: `stopped` is set (`detail` = reason).
  2. `stopped`: the budget is exceeded (`detail` names the limit). This is reported, not written.
  3. `plan`: `plan.status(slug).next` is not `done`. `detail` = that stage (spec, plan or tasks).
  4. `do`: a task of the feature is not yet integrated. The feature's tasks are the `imported_as` ids in `work/specs/<slug>/tasks.json`. "Integrated" means `run_state.commit` exists and is an ancestor of the build branch HEAD. `detail` = the first such task in dependency order whose dependencies are all integrated. `tasks` lists every task with `{ id, step, commit, integrated }`.
  5. `review`: no `code` review run whose recorded `head` is reachable from HEAD but not from the default branch (the same rule as the ship PR body, `lib/ship.js`).
  6. `fix`: such a review exists, but `state.fixed.review_run` is not that run's id. `detail` = the run id and the count of upheld findings at `fix_min` and above.
  7. `ship`: `state.shipped` is null.
  8. `ready`: the last saved `sir ship ready` result for the branch (`.sir/runs/ship/<branch>/ready.json`) is missing or its exit is not 0.
  9. `done`.
- **`sir build assume <slug> --json <file>`** takes `{stage, question, answer, why}`. It appends an entry to `assumptions.md` (creating it with a header) and returns `{ count }`. It refuses missing fields.
- **`sir build mark <slug> fixed --json <file>`** takes `{review_run, fixed[], filed[]}`. **`sir build mark <slug> shipped --json <file>`** takes `{pr, url}`. Both write state.
- **`sir build stop <slug> --reason "<text>" [--stage S]`** and **`sir build resume <slug>`** set and clear `stopped`.
- **`sir build budget <slug>`** returns `{ used: { tool_calls, tokens }, limits: { max_tool_calls, max_tokens }, exceeded, over: [names] }`. It counts `.sir/runs/traces.jsonl` rows with `ts >= state.started`:
  - `tool_calls` = rows with event `tool` or `tool_failure`;
  - `tokens` = the sum over sessions of the last `stop` row's `tokens.total`.

  Subagent transcripts are not counted; say so in the help text.
- **`sir build integrate <slug> <ID>`** requires:
  - the main checkout is on the build branch;
  - the task's run state has a `commit`.

  It runs `git merge --ff-only <commit>` in the main checkout and adds the id to `integrated`. It refuses, with the git error, when the fast-forward is not possible. When the commit is already an ancestor, it is idempotent.
- **`sir task commit <ID> [--cwd <worktree>]`** requires:
  - a receipt with status `verified`;
  - the worktree is on a branch that is not the default branch.

  It stages and commits every change in the worktree **except sir state** (`work/`, `.sir/`, `.claude/worktrees/`, judged by `gitinfo.SIR_OWNED`) with the message `<ID>: <title>`. It records `commit` (the sha) in run state. It is idempotent: with nothing to commit and a recorded commit equal to HEAD, it returns `{ committed: false, commit }`. It never commits on the default branch.

## Ship integration (`lib/ship.js`)

- The PR body gets an `## Assumptions` section, listing the entries of `work/specs/<slug>/assumptions.md`, when a build state's branch equals the ship branch and the file exists.
- `ship plan` and `ship prepare` work unchanged on the build branch: the current branch is the ship branch, and every task branch is already an ancestor. Add a test that proves it.

## Config (`schemas/config.schema.json`, `lib/config.js` defaults)

```yaml
build:
  version: keep        # keep | patch | minor | major  (what /sir:ship does in a build; keep = --no-bump)
  fix_min: medium      # critical | high | medium | low
  on_pre_existing: continue   # continue (record an assumption) | stop
  budget:
    max_tool_calls: null      # integer or null
    max_tokens: null          # integer or null
```

## Skills

- **`skills/build/SKILL.md`** (new; `disable-model-invocation: true`, because it pushes; `allowed-tools` covers every command the build-mode steps run).
  - Step 0 takes a brief path or a slug. A brief path's slug is its basename without `.md`.
  - Then `sir build start`.
  - The loop: `sir build status` → run that stage in build mode → status again, until `done` or `stopped`.
  - The final report: the PR URL, the assumptions count with the file path, tasks, review result, fixes, and filed follow-ups.
  - When `next` is `stopped`, it reports why. A later `/sir:build <slug>` runs `sir build resume` after the cause is addressed.
- **Build mode in each skill:** a `## Build mode` section, short, that overrides named steps only.
  - **plan:**
    - The brief replaces the interview. The Phase 0 survey runs as usual.
    - **Every** question for spec and plan is asked in **one** numbered list, once. That is the only question round of the whole build.
    - It writes the spec, runs `sir plan approve <slug> spec`, writes the plan and runs `plan approve plan`. No gate waits on the user.
    - It writes `tasks.json` and runs `plan import`.
  - **do:** a task id is given.
    - Questions with a recommendation are taken and recorded with `sir build assume`. Without one, the build stops (`sir build stop`).
    - The size check proceeds and records an assumption.
    - `pre_existing` failures follow `build.on_pre_existing`.
    - When the repair cap is exhausted, it writes the exhaustion report and stops the build.
    - Step 8 adds `sir task commit <ID> --cwd <worktree>`, ExitWorktree `keep`, and `sir build integrate <slug> <ID>`.
    - Step 9 doesn't wait.
  - **review:** `/sir:review code --yes`. An `only_untracked` scope stops the build (it should never happen on a committed branch).
  - **fix:** `--here --min <fix_min>`.
    - Each proposal is applied without asking.
    - A proposal that fails its proof is filed as a task with a draft contract, plus an assumption.
    - Findings below `fix_min` are filed as tasks with draft contracts.
    - Then `sir build mark <slug> fixed`.
  - **ship:** there are no approvals.
    - The bump follows `build.version`.
    - The commit message is `suggested_message`.
    - It pushes, opens the PR, then runs the `ship ready` / repair loop.
    - It runs `sir build mark <slug> shipped` once the PR exists.
    - When CI stays red after the repair cap, it stops the build.
- **Stop conditions** (the only times a build stops after the question round): a do question with no recommendation; an exhausted repair cap (task or CI); a contract found wrong; `pre_existing` with `on_pre_existing: stop`; a critical or high finding whose fix fails its proof; the budget exceeded; a policy deny it cannot route around.

## Checks (each prose rule gets a mechanical check)

- **Unit tests** for `lib/build.js` cover status ordering, assume, mark, stop and resume, budget, integrate, and `task commit`.
- **`test/e2e/build-lifecycle.test.js`** runs a full build through the real CLI and hook dispatcher, with a bare origin and the gh stubs. `status` must report each `next` in order: `plan` → `do` (×2 tasks) → `review` → `fix` → `ship` → `ready` → `done`. The PR body must contain the assumptions.
- **Contract tests:** every CLI command the build skill names exists and is covered by `allowed-tools`; every skill with a `## Build mode` section is named by `skills/build/SKILL.md`; and `skills/build/SKILL.md` names every `next` value that `lib/build.js` can return.
- **A live case**, `evals-live/hands-off-build/`, takes a brief to a green PR against a local bare origin and the gh-ready stub. It runs with `npm run e2e:build` and is **not** part of `npm run pr-check` until its cost is measured.
