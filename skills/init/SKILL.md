---
name: init
description: Set up sir in the current repository. Detects the stack and proposes test/lint/typecheck/build/format checks, then scaffolds .sir/ (config, policy, lessons) and the work/ task index. Safe to re-run; it only fills gaps. Use when the user says "set up sir", "initialize sir", "sir init", or wants to start using sir in a repo.
argument-hint: "[--yes]"
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git status*), Bash(git rev-parse*), Bash(gh auth status*)
---

# /sir:init — set up sir in this repo

Goal: leave the repo with a valid `.sir/config.yaml`, a starter `.sir/policy.yaml` (mode `warn`), `.sir/lessons.md`, `work/todo.md` (+ `tasks/`, `done/`), a short `CLAUDE.md` map if none exists, and `.sir/runs/` gitignored. Nothing existing is overwritten.

Follow [shared conventions](../_shared/conventions.md). CLI: `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"` (below: `sir`).

## Step 1 — Detect
Run `sir init detect`. If `.sir/config.yaml` already exists, say so: this run only fills missing keys and files.
If `is_git` is false, stop and tell the user sir needs a git repository (offer `git init`, but do not run it unasked).

## Step 2 — Confirm the proposal (one question)
Show a compact table: project name, task prefix, default branch, each check (`command` + `source`, and any `alternatives`), versioning scheme/files/changelog.
- Mark checks with no command as "not configured" — do not invent commands.
- If a proposed command looks wrong for this repo (e.g. a script that does not exist), say so.
Ask once: **"Use these settings?"** — options: *yes* (recommended) / *change something*. With `--yes`, skip the question — but only when the person typed `--yes` themselves (a skill delegating to init never passes it).
If the user changes values, apply them and show only the changed rows.

## Step 3 — Apply
Write the answers with the Write tool to `.sir/runs/input/init.json`:
```json
{"name": "...", "prefix": "...", "default_branch": "...", "checks": {"test": "...", "lint": null}, "versioning": {"scheme": "semver", "files": ["..."], "changelog": "CHANGELOG.md"}}
```
then run `sir init apply --json .sir/runs/input/init.json`.
Include only the keys the user confirmed or changed; omitted keys use detection.

## Step 4 — Verify on disk
Run `sir init verify` and print each result as ✓/✗. If anything is ✗, report it and stop — never claim success with a ✗.

## Step 5 — Optional extras (ask one at a time; default is skip)
1. **Statusline** (gives the context monitor a live reading and shows the active task): propose adding to `.claude/settings.local.json`
   `"statusLine": {"type": "command", "command": "node \"${CLAUDE_PLUGIN_ROOT}/bin/statusline.js\""}`.
   Show the diff; write only on *yes*; merge, never replace other keys.
2. **Model routing** (recommended): add `models: { implement: inherit, check: <model> }` to `.sir/config.yaml` so verifiers, refuters and validators are routed separately from the session model that writes code. Offer four options in this order: **Sonnet checks (Recommended)** (`check: sonnet`, the model the catch suite is calibrated on); **Opus checks** (`check: opus`, a stronger judge at a higher price per check, worth it for unattended `/sir:build` and `/sir:yolo` runs); **Haiku checks** (`check: haiku`, cheapest, catch rate not measured); **Skip** (no routing: checks run on the session model, as `check: inherit` would). Apply the chosen one with Edit; Skip writes nothing.
3. **Native permission baseline** (recommended): run `sir policy suggest-settings --no-sandbox` and show the `added` deny/ask rules for `.claude/settings.json` (committed, shared with the team). They keep the hard blocks in place even if the sir hook is disabled. Write with `sir policy suggest-settings --no-sandbox --write` only on *yes*. The OS sandbox is not offered by default: Claude Code's macOS sandbox blocks tools a build needs in ways no setting fixes, so an unattended `/sir:yolo` stops in it. If the user asks for it, `sir policy suggest-settings --write` adds it ([threat model](../../docs/threat-model.md)).

4. **Stack packs**: run `sir pack suggest`. For each suggested pack, offer it in one line (title + description). On *yes*: `sir pack add <id>`, then offer its `suggested_checks` (fill only unset checks, via Edit of `.sir/config.yaml`) and its `suggested_lessons` (each via `sir lessons add` on approval).

## Step 6 — Hand off
Report: files created / updated / kept (from Step 3), the policy mode (`warn`: destructive and protected actions are blocked, everything else is logged; switch to `enforce` in `.sir/policy.yaml` once the decision log looks right — `sir policy log --decision ask`), and next steps: `/sir:task add` for a single change, `/sir:plan feature <slug>` for something bigger.

## Under /sir:yolo
After an initiative's `scaffold` feature merges, [/sir:yolo](../yolo/SKILL.md) runs `sir yolo init` instead of this skill. On the next feature's build branch it does Step 3 with what `sir init detect` finds (a check left unset is filled), Step 4, and Step 5's two recommended extras: model routing when the config has no `models` key, and `sir policy suggest-settings --no-sandbox --write`. It skips the statusline and stack packs, which the run's report lists. Then it commits those files on that branch, never on the default branch.

## Guardrails
- **Never apply without the person's yes** (Step 2), even when another skill invoked this one. The only exception is `sir yolo init`, which runs without this skill (below): a person typing /sir:yolo is that yes.
- **Never overwrite** an existing CLAUDE.md, config, policy, or todo file.
- **Never write `.claude/settings*.json` without showing the diff and getting a yes.**
- **Do not commit** the scaffold; tell the user it is ready to commit (or to ship with their first task).
