---
name: review
description: Multi-agent review with a validated, severity-ranked report. Profiles: "code" (correctness, design, performance, maintainability, testing, API contract, security basics), "security" (secrets, dependencies, injection, authn/authz, data exposure, plus CI, IaC, container, frontend, LLM-agent and concurrency specialists chosen by what is in scope), "spec" (adversarial review of a requirements doc) and "plan" (a plan and its tasks against their spec and the real repo). Runs available linters/scanners first, fans out read-only specialists, has independent validators uphold or reject every finding against a proof standard, and remembers known findings across re-reviews. Never edits code. Use when the user asks for a code review, security review, audit, or "review my changes / this PR / this task".
argument-hint: "[<profile>] [--all | --paths a,b | --task ID | --spec SLUG] [--lite | --full] [--yes]"
allowed-tools: Read, Glob, Grep, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git diff*), Bash(git log*), Bash(git status*), Bash(git show*)
---

# /sir:review — validated multi-agent review

Specialists report; **validators decide**. Only findings an independent validator upheld appear in the report. Review-only: never edit code (use `/sir:fix` afterwards).

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`; in an agent's record command write that full path out (`<sir.js>` below — it is also `sir_cli` in `.sir/runs/env.json`).

## Step 1 — Scope & roster
Profile = first argument; the active kit decides which exist (`sir review profiles` — software: `code` (default), `security`, and `spec`/`plan` for documents). Scope default = changes on this branch vs the default branch, including uncommitted work; `--all` = whole repo; `--paths a,b`; `--task <ID>` = that task's worktree changes; `--spec <slug>` = a `/sir:plan` feature (spec profile → spec.md; plan profile → plan.md + tasks.json, with spec.md as the reference).
Run `sir review init <profile> [flags]`. If `empty` is true (no files in scope, or nothing outside sir's own state: `.sir/`, `work/`, and the `.gitignore`/`CLAUDE.md` that `/sir:init` writes), say so with its `reason` and stop without spawning agents; offer `--all` or `--paths`, and do not start either unasked.
If `scope.only_untracked` is true, every file to review is untracked (`scope.untracked`), which may be scratch rather than the change: list them in Step 2 and ask whether they belong in the review, even with `--yes`.

## Step 2 — Confirm (skip with `--yes`)
Show one box: profile, scope (kind, file count, base), specialists (with which loop), skipped specialists and why, pre-pass tools available / not installed, and `estimate.approx_input_tokens`. Ask once: **run it?** (recommended: yes). Offer `--lite` if the estimate is large.

## Step 3 — Deterministic pre-pass
`sir review prepass <profile> <run_id>`. Tools compute, agents judge: these results are leads for the specialists, never findings by themselves.

> Model routing: pass each agent's model from `sir models route` (see [conventions](../_shared/conventions.md#model-routing)).

## Step 4 — Specialists (parallel, read-only)
**Agents read their inputs from files and record their own results** — you pass paths and get back one line, so a long review never fills your context. Spawn every agent in the **foreground** (`run_in_background: false`): several in one message still run side by side, and only their replies come back — a background agent adds a launch message, a notification and status updates each, which across ~100 agents fills your context. Spawn one `sir:review-specialist` per roster entry, **all in one message**. Each prompt contains:
- the path of its brief (`brief` from Step 1): "Read your brief at <path> first";
- the working directory (`cwd` from Step 1) and the scope file list;
- the pre-pass summaries relevant to that lens (from `prepass.json`);
- `known_root_issues` to skip (already reported in earlier runs);
- for the `plan` profile: "spec.md is the baseline the plan must satisfy; the repository at `cwd` is ground truth for claims about existing code";
- "pass = 1", and its record command with the full CLI path: *"Record your JSON yourself: `node \"<sir.js>\" review add <profile> <run_id> --json - <<'JSON'` … `JSON`. If it prints `ok: false`, fix what it says and record again. Reply with only the command's last output."*

Never paste an agent's findings into a command yourself. A reply that is not `ok` after the agent's own retries: re-spawn it once with the errors; a second failure means that specialist's categories stay "not reported" in coverage.

**Loop-until-dry** (specialists marked `loop`): while `loop_done` is false, spawn that specialist again with the scope file list in a different order and "pass = <n>; these root issues are already found: <list>; look for different ones". Stop when `loop_done` is true (a pass found nothing new, or `max_passes` reached).

## Step 5 — Consolidate
`sir review consolidate <profile> <run_id>` → `to_validate` (deduplicated, ledger-known findings removed; each item is its id, severity, title, `validators_needed` and the `finding_file` holding the rest) and `votes_needed`.

## Step 6 — Validate (parallel, independent)
For every item in `to_validate`, spawn `validators_needed` `sir:review-validator` agents (critical/high get 3 — a 2-of-3 majority decides), **all in one message** (more than ~30 votes: send them in rounds of ~30). Each prompt is only: *"Validate the finding in `<finding_file>` (it holds the finding and its proof standard). Record your vote yourself: `node \"<sir.js>\" review validate <profile> <run_id> --json -` with a one-element array of your JSON. Reply with only the command's output."* — never the finding's text, never the specialist's other findings.
Then `sir review report` (Step 7): a finding short of its votes is in `unvalidated` — spawn its missing votes and report again.

## Step 7 — Report
`sir review report <profile> <run_id>` writes `REVIEW-REPORT.md` and updates the ledger. Present:
- **Recommendation** (`block` / `fix-before-merge` / `ok`), counts by severity, coverage %, and the report's `blocking` list (the findings at this profile's `block_on` severities — what a gate must fix before it passes) and `revise` list (its `revise_on` severities, default `block_on` — what a gate revises);
- each validated finding in one line: `[SEVERITY] title — file:line (ID)`;
- previously reported items still present;
- what was not run (missing tools, skipped specialists, unreported categories).
Offer `/sir:fix` for critical/high findings. Do not start it unasked.

## Guardrails
- **Never list a finding the validators did not uphold.** "Considered and dropped" stays in the appendix.
- **Never edit code, commit, or push** in this skill.
- **Never paste one specialist's findings into another specialist's or a validator's prompt** — independence is the point.
- If a specialist or validator crashes, report the gap (coverage shows it); never fill it in yourself.

## Build mode
When [/sir:build](../build/SKILL.md) runs this stage, run `/sir:review code --yes`: the default scope, which is the build branch against the default branch. Never ask the user anything. These override the named steps; the rest runs as written.
- **Step 1:** `empty: true`, or `scope.only_untracked` true (it should never happen on a committed branch), stops the build: `sir build stop <slug> --reason "review scope: <reason>" --stage review`.
- **Step 2** is skipped (`--yes`).
- **Step 7:** present the report, offer nothing, and return to the build loop; `/sir:fix` runs next in build mode.
