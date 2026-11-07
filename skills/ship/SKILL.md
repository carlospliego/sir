---
name: ship
description: Ship finished, verified sir work to GitHub. Creates a ship branch (never commits to the default branch), merges task worktrees with --no-ff, archives done tasks, updates the changelog and version files, commits with a message you approve, verifies everything from disk, pushes, opens a pull request whose body carries each task's evidence block, confirms the three shipped predicates (remote head = local, PR exists, versions consistent), then waits for CI and repairs failing checks within the repair cap, so it ends at a green PR or a clear stop reason. Use when the user says ship, release, open a PR, wrap up, or publish finished tasks.
argument-hint: "[--bump patch|minor|major] [--version X] [--branch NAME] [--draft]"
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Edit, Write, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git status*), Bash(git diff*), Bash(git log*), Bash(git rev-parse*), Bash(git ls-remote*), Bash(git push -u origin *), Bash(gh auth status*), Bash(gh pr view*)
---

# /sir:ship — verified work → pull request

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.
This is the only skill that commits sir state and pushes. It never force-pushes, never stashes, never pushes the default branch.

## Step 1 — Plan
`sir ship plan [--bump …] [--branch …]`. If `blockers` is non-empty, report them and stop. Show:
- tasks to ship (id, title, receipt status, worktree/branch) — warn on any task without a `verified` receipt and ask once whether to continue or run `/sir:verify` first;
- ship branch, version `current → next` (scheme), changelog file;
- other sir state changes that will be committed (e.g. a fresh `/sir:init` scaffold).
Ask once: **ship this?** (recommended: yes; the user may change branch or version).

## Step 2 — Prepare (local only)
`sir ship prepare [--branch B] [--version V]`. It creates the branch from the current checkout (uncommitted sir state comes along), commits each task worktree on its own branch, merges those branches with `--no-ff`, archives done tasks (links rewritten), updates the changelog and version files, and stages by explicit path. On `ok: false`, show `failed_at`/`reason`/`hint` and stop — never resolve a merge conflict silently.

## Step 3 — Commit (user approves the message)
Show `git diff --cached --stat` and the `suggested_message` (rewrite it to match the repo's commit style from `git log --oneline -10`). Append the session's commit attribution lines if your environment specifies any. Ask: **commit with this message?** On yes: `sir ship commit --json '{"message": "<approved message>"}'`.

## Step 4 — Independent verification
`sir ship verify --branch <B>` re-reads everything from disk (branch, clean tree, archived tasks, merged worktrees, version strings, changelog entries, todo links). Any ✗ → stop and report; fix and re-run, never push past a failure.

## Step 5 — Push & PR
1. `sir ship marker set --branch <B> --session ${CLAUDE_SESSION_ID}` — lets the policy gate allow this push (this branch only, this session, ≤1h).
2. `git push -u origin <B>`. Then confirm with `git ls-remote origin refs/heads/<B>`; if it does not match `git rev-parse HEAD`, retry the push up to 2 times, then stop and report.
3. `sir ship pr --branch <B> --base <default> --title "<pr_title>" --body-file <pr_body_file> --session ${CLAUDE_SESSION_ID}` (add `--draft` if asked). It is idempotent: a retry, or a PR that already exists for the branch, returns the existing PR instead of opening a second one. The gate asks for confirmation here in enforce mode — that is the final human gate.
4. `sir ship shipped --branch <B> --pr-url <url>` — all three predicates must be ✓.
5. **Wait for green CI:** `sir ship ready --pr <n> --wait` (`<n>` = `pr.number` from step 4, or the number at the end of the PR url). It polls every 30 s for up to 30 min. Act on its exit code:
   - **exit 0** — every check passed, no conflict, not behind, PR head = local head. Go to item 6 below.
   - **exit 1 where `reasons` holds only `failing_check` entries** — run the repair loop below.
   - **exit 1 with any other reason** (`conflict`, `behind`, `head_mismatch`), **exit 3** (checks still running at the cap) or **exit 4** (gh missing, not authenticated, or no such PR) — stop: report the `reasons` and `notes`, then go to item 6 below. Never rebase, merge the base branch into the PR, or force-push to get past them; the user decides.
   - Unresolved `review_threads` never block; list them in the report.

   **Repair loop.** Read the cap with `sir config get verify.repair_cap` (default 3) and count attempts. Each attempt, without asking:
   1. Read each failing check's `log_tail` from the `sir ship ready` output (when it has only a `log_note`, the log could not be fetched; if no failing check has a log, stop and report). Fix exactly the cause the log names, with the Edit and Write tools.
   2. `sir checks run all` — the fix must pass locally before it is pushed; if it cannot, stop and report.
   3. Write the commit message with the Write tool to `.sir/runs/input/ci-fix-<attempt>.txt`: the first line is `Fix CI: <check>` (the failing check names, comma-separated), then a blank line and the session's commit attribution lines if your environment specifies any.
   4. `sir ship commit --paths <files> --message-file <file>` — `<files>` = exactly the files you changed, comma-separated (never `.sir/runs/`). Note the returned `head` for the report.
   5. `sir ship marker set --branch <B> --session ${CLAUDE_SESSION_ID}` (re-set it: the marker lasts ≤1h), then `git push -u origin <B>` — a plain push of the same branch, never force.
   6. Wait again with `sir ship ready --pr <n> --wait` and act on its exit code as above.

   When the cap is reached and checks still fail, stop and report each failing check with the last lines of its log, then go to item 6.
6. On every path (green, stopped or failed): `sir ship marker clear`, then `sir ship cleanup` (removes merged task worktrees; never forced).

## Step 6 — Report
```
Shipped <B> → <PR url>
Tasks: <ids>   Version: <v>   Commit: <sha>
Predicates: remote = local ✓ · PR exists ✓ · versions consistent ✓
CI: green ✓ (<checks>)   Review threads: <n unresolved | none>
Repairs: <sha> Fix CI: <check> · … | none
```
Repairs: list every `Fix CI:` commit (sha and subject) made by the repair loop, or `none`.
Report anything partial plainly (e.g. "pushed but PR creation failed: <error>", "stopped: PR is behind main", "CI still failing after 3 repairs: <check>"). **Never report success unless `sir ship shipped` returned ok and `sir ship ready` exited 0.**

## Guardrails
- **Never commit or push on the default branch; never force-push; never stash.**
- **Never rebase, merge the base branch into the PR, or force-push**, even to get CI green; a conflict, a branch behind its base or a head mismatch is the user's call.
- **Never skip Step 4.** **Never edit the PR body to remove evidence.**
- **Never exceed `verify.repair_cap` CI repairs**, and repair only failing checks.
- Clear the ship marker on every path, including after a failure or a stop.
