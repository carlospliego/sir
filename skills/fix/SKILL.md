---
name: fix
description: Turn validated review findings into fix branches with regression tests and pull requests. For each chosen critical/high finding from a /sir:review run, a fix-author agent proposes a minimal patch plus a test; the CLI proves the test fails before and passes after, runs the suite, and commits on a fix branch; then sir pushes and opens a GitHub PR after you approve. Use when the user asks to fix review findings or "fix the high findings".
argument-hint: "[code|security] [run_id] [--finding ID] [--min high] [--dry-run]"
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git status*), Bash(git diff*), Bash(git log*), Bash(gh auth status*), Bash(gh pr view*)
---

# /sir:fix — validated findings → tested fix PRs

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## Step 1 — Select
`sir review findings <profile> [run_id] --min high` (default profile `security`, latest run, critical+high). With `--finding ID` take just that one. If none: say so and stop.
Pre-flight: `sir git preflight --no-fetch` must show no `dirty_outside_sir`; `gh auth status` must succeed (else fixes can be committed but not opened as PRs — ask whether to continue without PRs).

> Model routing: pass each agent's model from `sir models route` (see [conventions](../_shared/conventions.md#model-routing)).

## Step 2 — Propose (parallel, confined)
For each finding: `sir fix prepare <profile> <run_id> <finding_id>` (gives `out_dir`), then spawn one `sir:fix-author` agent per finding **in one message** with: the finding JSON, `out_dir`, the repo's test command hint, and "write only inside out_dir; return only your JSON block". Validate each return: `sir return check fix-author --json '<output>'`.

## Step 3 — Review each proposal with the user (one at a time)
Show the finding title, the diff (`cat` the diff file), and the test file. Ask: **apply / edit / skip / stop**.
- *edit*: take the user's change request back to the same fix-author (or edit the proposal files under `.sir/runs/fix/` yourself if trivial) and show again.

## Step 4 — Apply (deterministic)
`sir fix apply <profile> <run_id> --json '<fix-author return>'` (try `--dry-run` first if the user wants). It: creates `fix/<finding-id>` when on the default branch, requires the regression test to **fail** first, applies the patch, requires the test and the full suite to **pass**, then commits with a `Fixes-finding:` trailer. On any failure it reverts what it created and reports `failed_at` — show that and move to the next finding; never force it through.
Apply each finding on its own branch: after a commit, return to the default branch (`git switch <default>`) before the next one.

## Step 5 — Push & PR (each needs the user's go-ahead)
Ask once per branch: **push and open a PR?** On yes: `git push -u origin <branch>`, then `gh pr create --base <default> --head <branch> --title "<commit subject>" --body "<finding, evidence, validator proof, test>"`, then confirm with `gh pr view <branch> --json url`. Never report a PR that `gh pr view` does not show.

## Guardrails
- **Only validated findings** (`upheld`) are fixed; never invent a fix for something the review did not uphold.
- **Never skip the red→green proof**; never commit on the default branch; never force-push.
- **One finding per branch and PR.**
