---
name: build
description: Hands-off, from a brief to a green pull request. Asks one round of questions, then runs plan, do, review, fix and ship in build mode with no further input - each verified task is committed onto a build/<slug> branch, review findings at build.fix_min (default medium) and above are fixed with red-green proof, lower ones are filed as tasks, and the PR lists every assumption the build made. Stops only on a stop condition (a question with no recommendation, an exhausted repair cap, a wrong contract, a budget) and resumes later. Use when the user says "build", "take this brief to a PR", or "hands-off".
argument-hint: "<brief path> | <slug> [--once]"
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git status*), Bash(git diff*), Bash(git log*), Bash(git show*), Bash(git ls-files*), Bash(git fetch*), Bash(git pull --ff-only*), Bash(git worktree*), Bash(git rev-parse*), Bash(git ls-remote*), Bash(git push -u origin *), Bash(gh auth status*), Bash(gh pr view*)
---

# /sir:build — brief → green PR

A thin conductor. `sir build status` says which stage is next, from files sir already writes; you run that stage by following its skill in **build mode**, then ask again. One question round (in plan), no approvals, no waiting.

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## Step 0 — Start or resume
- The argument (its first word) is a brief path (a file, usually `work/briefs/<slug>.md`) or a slug. A brief's slug is its basename without `.md`. A later word `--once` runs one stage only (Step 2). A build of some of a planned feature's tasks is started from a terminal with the build start command plus `--feature <feature> --tasks <ids>`; after that `/sir:build <slug>` resumes it like any other, its plan stage already done.
- Brief path: `sir build start <slug> --brief <path> --session ${CLAUDE_SESSION_ID}`. Slug: `sir build start <slug> --session ${CLAUDE_SESSION_ID}`. It refuses when sir's hooks are not running in this session (its policy gate would be off). It moves the main checkout to `build/<slug>` (cut from its HEAD) or switches back to it. A refusal (`ok: false`): report its `reason` and stop (it refuses a Claude Code older than sir's minimum, too). Report any `warnings` once, then go on.
- Under [/sir:yolo](../yolo/SKILL.md), `sir build status` reports `yolo: <initiative>`: plan asks no question round, and the PR is merged by `sir yolo merge` once it is green. Everything else runs as written.
- `resumed: true` with `state.stopped` set: the user running `/sir:build <slug>` again means the cause is addressed. Run `sir build resume <slug>` and say which stop it clears.

## Step 1 — Read the stages
Run every stage in this session: read `${CLAUDE_PLUGIN_ROOT}/skills/<stage>/SKILL.md` the first time the stage comes up, and follow it with its `## Build mode` section applied (it overrides the named steps only; everything else runs as written). `<slug>` in a build mode is this build's slug.

## Step 2 — The loop
Run `sir build status <slug>`, act on `next`, then run status again. Repeat until `next` is `done` or `stopped`.

With `--once`, run exactly one stage: act on the first `next`, then go to Step 3 without asking status again, so the session ends there. `sir loop <slug>` runs each stage this way in a fresh headless session, so no stage re-reads the context of the ones before it; it runs every stage but `plan`, whose question round needs you.
- `sync` — the default branch moved under this build (another feature merged first) and `sir build sync` could not carry it in alone: `detail` names the files in conflict, or the checks that failed after the merge. In this checkout, resolve each conflicted file so both sides keep working (never drop what the default branch added), or fix the code the failing checks name, with the Edit and Write tools; then `sir build sync <slug> --continue`. It commits the merge and runs every check; the build then goes through review, fix and ship again. Never merge, rebase, take a side of a conflict with git, or commit yourself: sir does those.
- `plan` — [/sir:plan](../plan/SKILL.md#build-mode) `feature <slug>` in build mode, from the brief; `detail` is the stage to resume at (`spec`, `plan` or `tasks`). The build's one question round happens here.
- `do` — [/sir:do](../do/SKILL.md#build-mode) `<detail>` in build mode (`detail` is the task id, the next in dependency order). When `batch` lists more than one task (`build.parallel` above 1), run them together as [/sir:do's batch](../do/SKILL.md#a-batch) describes. When `reverify` is set, a cherry-picked task waits for its criteria to pass again on the build branch: do only its re-verification ([/sir:do's batch](../do/SKILL.md#a-batch), step 8). `build.parallel` is the most sir may run at once; `parallel_width` and `parallel_why` say what it allows now and why. `hot_append` names hot files tasks mostly append to (a registry), each with a `suggestion` to split it into one fragment per task; report it, never restructure the project in the build. `sir build parallel-stats` shows how well this project's task file predictions hold; `sir build parallel-reset` clears a parallel-unsafe mark once the checks no longer share state between checkouts.
- `review` — [/sir:review](../review/SKILL.md#build-mode) in build mode: `code --yes` on the build branch.
- `fix` — [/sir:fix](../fix/SKILL.md#build-mode) in build mode for the review run `review.run_id`.
- `ship` — [/sir:ship](../ship/SKILL.md#build-mode) in build mode, Steps 1 to 6.
- `ready` — the PR exists but the last `sir ship ready` was not green: [/sir:ship](../ship/SKILL.md#build-mode) in build mode, from Step 5 item 5 (the ready and repair loop) through item 6.
- `stopped` — report `detail` (the reason, or `budget exceeded: …`) and go to Step 3.
- `done` — go to Step 3.

Between stages there is nothing to ask and nothing to wait for. If a stage ends and status names the same `next` and `detail` as before it, stop: `sir build stop <slug> --reason "no progress at <next>: <detail>" --stage <next>`.

## Stop conditions
After the question round, the build stops only for these. Each stops with `sir build stop <slug> --reason "<text>" --stage <stage>` from the stage that hits it; the next status says `stopped`.
- A `/sir:do` question with no recommendation (`--stage do`).
- An exhausted repair cap: a task's AC after the exhaustion report (`--stage do`), or CI still red after the ship repair cap (`--stage ready`).
- A contract found wrong or impossible (`--stage do`). Under `/sir:yolo`, a wrong criterion is corrected instead, and a question with no clear recommendation is answered ([/sir:do's build mode](../do/SKILL.md#build-mode)).
- A `pre_existing` check failure with `build.on_pre_existing: stop` (`--stage do`).
- A critical or high finding whose fix fails its red→green proof (`--stage fix`).
- The budget exceeded (`build.budget` in `.sir/config.yaml`): nothing to run; `sir build status` reports `stopped` itself at the next stage boundary.
- A policy deny it cannot route around (`--stage <the stage>`): never retry a denied call in another form.

Anything else a stage would stop and hand to a person for (a ship blocker, a PR conflict, `only_untracked`) stops the build the same way. A stopped build stays on `build/<slug>`; once the cause is addressed, `/sir:build <slug>` runs `sir build resume <slug>` and picks up where it stopped. A budget stop clears only when the limit is raised.

## Step 3 — Report
From the last `sir build status` (`shipped`, `tasks`, `review`, `fixed`, `assumptions`) and `sir build budget <slug>`:
```
/sir:build <slug> — done | stopped at <stage>: <reason>
PR: <shipped.url | none>   Branch: build/<slug>
Tasks: <id> ✓ integrated · …
Review: <review.run_id>, <review.upheld> upheld   Fixed: <fixed.fixed | none>
Filed: <fixed.filed | none>
Assumptions: <assumptions.count> in <assumptions.file>
Budget: $<used.usd> · <used.tool_calls> tool calls · <used.tokens> tokens (<used.subagent_tokens> in subagents)
Sandbox: <sandbox.enabled ? on : off> · <sandbox.bypass_denied> attempt(s) to leave it refused
Lessons: <lessons.count> retro candidate(s): <lessons.top ids | none> — /sir:retro reviews and applies them
Registry files: <hot_append[].suggestion, one per line | none>
```
The Lessons line comes from `sir build status` (`lessons`, what `sir retro signals` found since the build started); report it, never apply a lesson in the build. On a stop, add what to do about it and that `/sir:build <slug>` resumes. With `--once` and the build not done or stopped, end with the next stage and how to run the rest unattended, with the CLI's full path: `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" loop <slug>` in a terminal (one fresh session per stage), or `/sir:build <slug>` to go on here. Never report `done` unless `sir build status` said `done`.

## Guardrails
- **One question round**, in plan. After it, a question with a recommendation is answered with it and recorded (`sir build assume`); one without stops the build.
- **Stay inside the OS sandbox.** Never set `dangerouslyDisableSandbox`: the gate refuses it during a build [sandbox-bypass]. `sir build start` writes the settings a build needs. If the sandbox still blocks a step, stop the build and name the command.
- **Never commit or push yourself.** Commits come from `sir task commit`, `sir fix apply --here` and `sir ship commit`; the push is `/sir:ship`'s. Never on the default branch, never a force-push.
- **Never skip verification, a red→green proof or `sir ship verify`** to keep a build moving: stop it instead.
- **Never shorten a stage.** Build mode overrides only the steps it names; every other step of the stage skill runs as written, however small the task (the survey, EnterWorktree, both verification rounds). No one is watching, so the steps are the only check.
- **Follow the [shared conventions](../_shared/conventions.md) exactly**: JSON input written with the Write tool, one simple command per Bash call, the CLI called by its full path (never wrapped in a shell function or variable), no heredocs or `sed -i` edits.
- **Never edit `.sir/runs/build/`** by hand: state changes go through `sir build …`.
