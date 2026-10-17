---
name: init
description: Set up sir in the current repository. Picks the kit (software by default — detects the stack and proposes test/lint/typecheck/build/format; or a kit another plugin hands over with --kit <dir>, e.g. a book), proposes its checks, and scaffolds .sir/ (config, policy, lessons), the work/ task index and the kit's files. Safe to re-run; it only fills gaps. Use when the user says "set up sir", "initialize sir", "sir init", or wants to start using sir in a repo.
argument-hint: "[--yes] [--kit <dir|id>] [--update-kit]"
allowed-tools: Read, Glob, Grep, Bash(node *sir.js *), Bash(git status*), Bash(git rev-parse*), Bash(gh auth status*)
---

# /sir:init — set up sir in this repo

Goal: leave the repo with the right kit active, a valid `.sir/config.yaml`, a starter `.sir/policy.yaml` (mode `warn`), `.sir/lessons.md`, `work/todo.md` (+ `tasks/`, `done/`), a short `CLAUDE.md` map if none exists, and `.sir/runs/` gitignored. Nothing existing is overwritten.

Follow [shared conventions](../_shared/conventions.md). CLI: `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"` (below: `sir`).

## Step 0 — Kit
The kit is the domain knowledge sir works with (what to produce, which checks, reviewers and gates). Default: the bundled `software` kit.
- `--kit <dir>` (a kit plugin such as sir-book passes its own kit directory): `sir kit add <dir>` vendors it into `.sir/kits/<id>/` (committed with the repo). If it is already there: with `--update-kit`, `sir kit add <dir> --replace` and show `git diff --stat .sir/kits`; otherwise keep the repo's copy. Use `--kit <id>` below.
- `--kit <id>`: a bundled kit (`sir kit list`) or one already in `.sir/kits/`.

## Step 1 — Detect
Run `sir init detect [--kit <id>]`. If `.sir/config.yaml` already exists, say so: this run only fills missing keys and files.
If `is_git` is false, stop and tell the user sir needs a git repository (offer `git init`, but do not run it unasked).

## Step 2 — Confirm the proposal (one question)
Show a compact table: kit, project name, task prefix, default branch, each check (`command` + `source`, and any `alternatives`), versioning scheme/files/changelog.
- Mark checks with no command as "not configured" — do not invent commands.
- If a proposed command looks wrong for this repo (e.g. a script that does not exist), say so.
Ask once: **"Use these settings?"** — options: *yes* (recommended) / *change something*. With `--yes`, skip the question — but only when the person typed `--yes` themselves (a skill delegating to init, such as `/sir-book:init`, never passes it).
If the user changes values, apply them and show only the changed rows.

## Step 3 — Apply
```bash
sir init apply [--kit <id>] --json - <<'JSON'
{"name": "...", "prefix": "...", "default_branch": "...", "checks": {"test": "...", "lint": null}, "versioning": {"scheme": "semver", "files": ["..."], "changelog": "CHANGELOG.md"}}
JSON
```
Include only the keys the user confirmed or changed; omitted keys use detection.

## Step 4 — Verify on disk
Run `sir init verify` and print each result as ✓/✗. If anything is ✗, report it and stop — never claim success with a ✗.

## Step 5 — Optional extras (ask one at a time; default is skip)
1. **Statusline** (gives the context monitor a live reading and shows the active task): propose adding to `.claude/settings.local.json`
   `"statusLine": {"type": "command", "command": "node \"${CLAUDE_PLUGIN_ROOT}/bin/statusline.js\""}`.
   Show the diff; write only on *yes*; merge, never replace other keys.
2. **Model routing** (recommended): propose `models: { implement: inherit, check: sonnet }` in `.sir/config.yaml` so verifiers and validators are routed separately from the session model that writes code (use `haiku` for cheaper checks, or keep `inherit`). Apply with Edit only on *yes*.
3. **Native permission baseline + OS sandbox** (recommended): run `sir policy suggest-settings` and show the `added` deny/ask rules and the `sandbox` block for `.claude/settings.json` (committed, shared with the team). The deny rules keep the hard blocks in place even if the sir hook is disabled; the sandbox confines Bash writes to the project and limits network to the git host and this stack's package registries. Offer `--no-sandbox` if the user declines that part. Write with `sir policy suggest-settings --write` only on *yes*.

4. **Stack packs** (software kit only): run `sir pack suggest`. For each suggested pack, offer it in one line (title + description). On *yes*: `sir pack add <id>`, then offer its `suggested_checks` (fill only unset checks, via Edit of `.sir/config.yaml`) and its `suggested_lessons` (each via `sir lessons add` on approval).

## Step 6 — Hand off
Report: the kit, files created / updated / kept (from Step 3), the policy mode (`warn`: destructive and protected actions are blocked, everything else is logged; switch to `enforce` in `.sir/policy.yaml` once the decision log looks right — `sir policy log --decision ask`), and next steps:
for the software kit `/sir:task add` for a single change, `/sir:plan feature <slug>` for something bigger; for another kit, the commands its spine line lists (`sir spine`).

## Guardrails
- **Never apply without the person's yes** (Step 2), even when another skill invoked this one.
- **Never overwrite** an existing CLAUDE.md, config, policy, or todo file.
- **Never write `.claude/settings*.json` without showing the diff and getting a yes.**
- **Do not commit** the scaffold; tell the user it is ready to commit (or to ship with their first task).
