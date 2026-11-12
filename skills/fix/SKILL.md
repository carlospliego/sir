---
name: fix
description: Turn validated review findings into fix branches with regression tests and pull requests. For each chosen critical/high finding from a /sir:review run, a fix-author agent proposes a minimal patch plus a test; the CLI proves the test fails before and passes after, runs the suite, and commits on a fix branch; then sir pushes and opens a GitHub PR after you approve. With --here it commits each fix on the current feature branch instead (findings on an unshipped branch, whose own PR carries them). Use when the user asks to fix review findings or "fix the high findings".
argument-hint: "[code|security] [run_id] [--finding ID] [--min high] [--here] [--dry-run]"
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Write, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git status*), Bash(git diff*), Bash(git log*), Bash(gh auth status*), Bash(gh pr view*)
---

# /sir:fix — validated findings → tested fix PRs

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

**Two modes.** Default: one `fix/<finding-id>` branch and PR per finding, cut from the default branch. **`--here`**: fix review findings on the current feature branch (for example an unshipped branch that `/sir:review` just reviewed): each fix is one commit on this branch with the same red→green proof, no `git switch`, and no per-finding PR (the branch's own PR carries them). `--here` refuses on the default branch.

## Step 1 — Select
`sir review findings <profile> [run_id] --min high` (default profile `security`, latest run, critical+high; pass the user's `--min` if given). With `--finding ID` take just that one. If none: say so and stop.
Pre-flight: `sir git preflight --no-fetch` must show no `dirty_outside_sir`. With `--here`, its `branch` must not be the default branch (if it is, stop and say so: `--here` refuses on the default branch); skip the `gh` check. Otherwise `gh auth status` must succeed (else fixes can be committed but not opened as PRs — ask whether to continue without PRs).

> Model routing: pass each agent's model from `sir models route` (see [conventions](../_shared/conventions.md#model-routing)).

## Step 2 — Propose (parallel, confined)
For each finding: `sir fix prepare <profile> <run_id> <finding_id>` (gives `out_dir`), then spawn one `sir:fix-author` agent per finding **in one message** with: the finding JSON, `out_dir`, the repo's test command hint, and "write only inside out_dir; return only your JSON block". Validate each return: `sir return check fix-author --json '<output>'`.
With `--here`, the fixes stack on one branch: if two findings touch the same lines, propose and apply them one at a time, so each patch is written against the commit before it.

## Step 3 — Review each proposal with the user (one at a time)
Show the finding title, the diff (`cat` the diff file; a coverage finding has none and shows its `mutant` instead), and the test file. Ask: **apply / edit / skip / stop**.
- *edit*: take the user's change request back to the same fix-author (or edit the proposal files under `.sir/runs/fix/` yourself if trivial) and show again.

## Step 4 — Apply (deterministic)
`sir fix apply <profile> <run_id> --json '<fix-author return>'` (try `--dry-run` first if the user wants). It: creates `fix/<finding-id>` when on the default branch, requires the regression test to **fail** first, applies the patch, requires the test and the full suite to **pass**, then commits with a `Fixes-finding:` trailer. On any failure it reverts what it created and reports `failed_at` — show that and move to the next finding; never force it through.
Apply each finding on its own branch: after a commit, return to the default branch (`git switch <default>`) before the next one.
With `--here`: `sir fix apply <profile> <run_id> --here --json '<fix-author return>'` commits on the current branch (`mode: "here"`; it refuses on the default branch with `failed_at: "branch"`). Apply the findings one after another on this branch: no `git switch` between them, and no per-finding PR.

## Step 5 — Push & PR (each needs the user's go-ahead)
Ask once per branch: **push and open a PR?** On yes: `git push -u origin <branch>`, then `gh pr create --base <default> --head <branch> --title "<commit subject>" --body "<finding, evidence, validator proof, test>"`, then confirm with `gh pr view <branch> --json url`. Never report a PR that `gh pr view` does not show.
With `--here`, skip this step (no per-finding PR): report each finding's commit (`commit`, `test_target`) and that the branch's own PR (or `/sir:ship`) carries them.

## Guardrails
- **Only validated findings** (`upheld`) are fixed; never invent a fix for something the review did not uphold.
- **Never skip the red→green proof**; never commit on the default branch; never force-push.
- **One finding per branch and PR**; with `--here`, one finding per commit on the current branch.

## Build mode
When [/sir:build](../build/SKILL.md) runs this stage, it runs as `code <run_id> --here --min <fix_min>`: `<run_id>` is `review.run_id` from `sir build status`, and `<fix_min>` comes from `sir config get build.fix_min` (default `medium`). Never ask the user anything. These override the named steps; the rest runs as written.
- **Step 1:** none at `fix_min` or above is not a stop: go on to filing.
- **Step 3:** apply each proposal without asking.
- **Step 4:** a proposal that fails (`failed_at`, including its red→green proof) is never forced. At critical or high it stops the build: `sir build stop <slug> --reason "<finding id>: fix failed at <failed_at>" --stage fix`. Below that, file it as a task (next item) and record an assumption: write `{"stage": "fix", "question", "answer", "why"}` to `.sir/runs/input/assume-<n>.json` and run `sir build assume <slug> --json .sir/runs/input/assume-<n>.json`.
- **Filing:** each upheld finding below `fix_min` (`sir review findings code <run_id> --min info` lists them all), and each failed fix below high, becomes a task with a draft contract: write `{"title", "goal", "inputs" (file:line, the finding id), "acceptance_criteria": [at least one falsifiable criterion]}` to `.sir/runs/input/filed-<n>.json` with the Write tool and run `sir task add --json .sir/runs/input/filed-<n>.json`.
- **Then** write `{"review_run": "<run_id>", "fixed": [<finding ids committed>], "filed": [<task ids filed>]}` to `.sir/runs/input/fixed.json` and run `sir build mark <slug> fixed --json .sir/runs/input/fixed.json`, also when both lists are empty. Return to the build loop.
