# Hands Off Prereqs — spec

<!-- Written by /sir:plan. Keep it about WHAT and WHY; the plan covers HOW. -->

Source brief: `work/briefs/hands-off-prereqs.md`.

## Problem
The owner, who is sir's only user and developer, wants a thin `/sir:build SPEC` later: hand sir a spec, answer one round of questions, and come back to a green PR. Four gaps make an unattended run unsafe today, or let it end in a state nobody has checked:

1. **The policy gate fails open.** An exception in the gate, or a stdin read that times out and leaves the input empty, lets the tool call run, destructive ones included.
2. **Failures already on the base branch look like the task's fault.** `sir checks run` reports only pass or fail, so `/sir:do` spends repair attempts on a failure that was already there.
3. **Shipping stops at "PR opened".** Nothing watches CI, so "done" can mean a red PR.
4. **Multi-task `/sir:do` (the parallel `implementer` path) adds surface nobody uses.** Tasks will run one at a time, so that path is code to delete, not to test.

It is solved when each of these behaves as described below and is backed by a test.

## Goals / non-goals
- Goal: the gate denies on error, except for read-only tools.
- Goal: check failures that also happen at the task's base commit are marked `pre_existing` and do not use up repair attempts.
- Goal: `sir ship ready` reports whether a PR is green, and `/sir:ship` waits for it and repairs failing CI within the repair cap.
- Goal: multi-task `/sir:do` and the `implementer` agent are gone.
- Non-goal: `/sir:build` itself. It gets designed later, from the dry-run log.
- Non-goal: running all tasks on one shared branch. `/sir:do` keeps one worktree per task, and `/sir:ship` keeps merging them.
- Non-goal: a new policy mode, a grant system, a state machine, or any organisation, team or multi-user feature.
- Non-goal: rebasing, merging the base into the branch, or force-pushing to make a PR ready.

## User stories

### US-1 — The gate fails closed
As the owner, I want a PreToolUse call to be denied when the sir policy gate itself fails, so that a bug in sir can never let a destructive call through during an unattended run.

Acceptance criteria:
- AC-1.1: When the policy-gate handler throws during a `pre-tool` event for a tool that is not in `READ_TOOLS` (for example Bash, Edit, Write), `hooks/bin/sir-hook.js pre-tool` prints `permissionDecision: "deny"`, and the `permissionDecisionReason` contains the error message.
- AC-1.2: When the same throw happens for a tool in `READ_TOOLS` (Read, Grep, Glob), the gate prints no deny.
- AC-1.3: A `pre-tool` event whose stdin is empty, cannot be parsed as JSON, is not an object with a string `tool_name`, or times out is denied. The reason says the hook input could not be read and names `SIR_POLICY=off` as the kill switch.
- AC-1.4: With `SIR_POLICY=off` set, the gate prints nothing for AC-1.1 to AC-1.3.
- AC-1.5: A handler that throws on any other event (`session-start`, `post-tool`, `post-tool-failure`, `stop`, `subagent-stop`, `pre-compact`) still produces no stdout, and the process exits 0.
- AC-1.6: `test/policy.test.js` contains parser stress cases. Each of `git push --force`, `rm -rf src` and `cat .env` is wrapped in `bash -c` nested 2 and 3 deep, in a heredoc fed to `bash`, in `$(…)`, behind an env prefix (`FOO=1 …`), and behind `command`, `env` and `nohup`. Every case is classified `destructive` or `protected`, and `policy.evaluate` never throws.

### US-2 — Failures already on the base branch are marked
As the owner, I want a check that also fails at the task's base commit to be marked as pre-existing, so that `/sir:do` doesn't spend repair attempts on a failure the task did not cause.

Acceptance criteria:
- AC-2.1: When `sir checks run NAME --task ID` gets `fail` and the task's run state has a `base_commit`, the result has `pre_existing: true` if the same check also fails at `base_commit`, and `pre_existing: false` if it passes there.
- AC-2.2: The base run happens in a throwaway git worktree under `.sir/runs/`. Afterwards `git worktree list` has no entry for it and its directory is gone, and this holds even when the check fails, errors, or times out.
- AC-2.3: A second failing run with the same `base_commit`, check name and command reuses the cached base result, reports `cached: true`, and creates no worktree.
- AC-2.4: When `checks.setup` is configured, it runs in the base worktree before the check. If setup fails, the result is never `pre_existing: true`, and it records that the base could not be checked (with the setup log path). When `checks.setup` is not configured, the check runs in the base worktree as-is.
- AC-2.5: `sir checks run all` never runs `checks.setup` as a check.
- AC-2.6: A passing check, a run without `--task`, and a task with no `base_commit` all skip the base run, and their results carry no `pre_existing` field.
- AC-2.7: The task's run state (`sir task state <ID>`) keeps the `pre_existing` flag for each check.
- AC-2.8: `skills/do/SKILL.md` tells `/sir:do` to record a pre-existing failure and ask once instead of starting a repair attempt for it, and a test asserts that this text is present.

### US-3 — `sir ship ready` reports whether a PR is green
As the owner, I want one command that says whether an open PR is ready to merge, so that "shipped" means CI is green and not just that a PR exists.

Acceptance criteria:
- AC-3.1: `sir ship ready --pr N` exits 0 when every check on the PR passed, the PR has no conflicts, it is not behind its base, and the PR head SHA equals local `HEAD`.
- AC-3.2: It exits 1 with a `reasons` list naming every cause that applies: each failing check (name and link), a conflict, being behind the base, or a PR head that differs from local `HEAD`.
- AC-3.3: Without `--wait`, it exits 3 while any check is still running. With `--wait`, it polls every 30 s for up to 30 min by default (overridable with `--interval` and `--timeout`), then exits 0 or 1 when the checks finish, or 3 if they are still running at the cap.
- AC-3.4: It exits 4 when the PR cannot be read (`gh` missing, auth failed, no such PR).
- AC-3.5: Unresolved review threads are listed in the output and never change the exit code.
- AC-3.6: Tests cover every exit code with a stubbed `gh` and no network access.

### US-4 — `/sir:ship` waits for green and repairs CI
As the owner, I want `/sir:ship` to wait for CI after opening the PR and fix failing checks itself, within the repair cap, so that a ship run ends at a green PR or at a clear report of why it did not.

Acceptance criteria:
- AC-4.1: `skills/ship/SKILL.md` runs `sir ship ready --pr N --wait` after `sir ship shipped`, and reports success only when it exits 0.
- AC-4.2: On exit 1 caused by failing checks, the skill reads the failing check's log, fixes the cause, commits without asking with the message `Fix CI: CHECK` (plus the session's attribution lines), pushes the same branch without force, and waits again. It does this at most `verify.repair_cap` times, and the final report lists every repair commit.
- AC-4.3: On a conflict, being behind the base, a head mismatch, exit 3 at the cap, or exit 4, the skill stops and reports the reason. It never rebases, merges the base, or force-pushes.
- AC-4.4: A test asserts that the skill text contains the `ship ready` call, the repair cap, and the stop cases.

### US-5 — Multi-task `/sir:do` and `implementer` are removed
As the owner, I want the parallel task path deleted, so that sir only keeps code that the one-task-at-a-time flow uses.

Acceptance criteria:
- AC-5.1: `agents/implementer.md` does not exist, and `grep -rn implementer` over `agents/ skills/ lib/ bin/ schemas/ hooks/ test/ README.md` finds nothing.
- AC-5.2: The `argument-hint` in `skills/do/SKILL.md` no longer accepts several ids, and the file contains neither "Several ids" nor a "Multi-task mode" section. `/sir:do <ID>` and `/sir:do next` are still documented.
- AC-5.3: The README "How it works" diagram and the paragraph under it no longer describe parallel implementers.
- AC-5.4: At each place SPEC.md and SPEC-v3.md mention the implementer or multi-task runs, a dated note says they were removed by hands-off-prereqs. The original text stays.
- AC-5.5: `npm run lint && npm test` and `npm run validate` pass.

## Constraints & assumptions
- The repo rules in `.claude/CLAUDE.md` apply: every bug fix starts with a failing test (US-1 is a bug fix), zero runtime dependencies, Node ≥18, CommonJS, POSIX-portable, and `npm run lint && npm test` must pass.
- No new policy mode, grant system or state machine.
- Assumption: only the policy-gate handler fails closed. The `model-route` PreToolUse handler, and every handler on other events, keep failing safe (no output).
- Assumption: on an empty or unparseable PreToolUse input the tool is unknown, so every call is denied, read-only ones included. `SIR_POLICY=off` is the way out.
- Assumption: the base-run cache lives under `.sir/runs/`, which is gitignored and keyed by base commit, check name and command.
- Assumption: a PR with no CI checks at all counts as ready, and the output notes that no checks ran. GitHub's "mergeable: unknown" (still computing) counts as still running (exit 3).
- Assumption: CI-repair commits use the existing ship marker (≤1 h, this branch only) so the gate allows the push. The marker is cleared afterwards, including on failure.
- Decided by the owner (2026-11-06): no version bump when this ships (the release is on hold), so `/sir:ship` changes no version file; `versioning.scheme` goes back to `semver` in the same PR. Also optional `checks.setup`, stop on conflict or behind base, a 30 min wait cap with 30 s polling, CI-repair commits made without asking, and dated superseded notes in the SPECs.

## Success metrics
- Every AC above passes `/sir:verify`.
- The dry run on sir itself reaches `sir ship ready` exit 0 on its own PR.
- Every intervention during the dry run is logged in `work/briefs/dry-run-log.md`.

## Open questions
- None blocking.
