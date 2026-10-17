---
name: init
description: Set up a repository to write a fiction book with sir — initializes the sir core with the book kit (vendored into .sir/kits/book/), scaffolds book/ (spec template, bible, outline) and manuscript/, and configures the chapter checks. Safe to re-run; it only fills gaps and can update the vendored kit. Use when the user wants to start a book, set up a book repo, or says "sir-book init".
argument-hint: "[--update-kit]"
disable-model-invocation: true
allowed-tools: Read, Glob, Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*), Bash(git status*), Bash(git rev-parse*), Bash(git init*)
---

# /sir-book:init — set up a book repo

Follow [conventions](../_shared/conventions.md).

## Step 1 — Initialize sir with the book kit
Invoke the **Skill** tool with skill `sir:init` and args `--kit "${CLAUDE_PLUGIN_ROOT}/kit"` (add `--update-kit` if the user passed it). The core's init vendors this plugin's kit into `.sir/kits/book/`, sets `kit: book` in `.sir/config.yaml`, takes the task prefix and checks from the kit, and scaffolds the book tree from the kit's templates (it never overwrites a file).
If the Skill tool reports that `sir:init` does not exist, the sir core plugin is not enabled: tell the user to install/enable `sir` from the same marketplace and stop.

## Step 2 — Verify on disk
Run each and print ✓/✗; stop on any ✗:
- `sir kit show` → `id` is `book`, `source` is `repo`.
- `book/spec.md`, `book/outline.yaml`, `book/bible/{characters,world,timeline,threads,glossary}.yaml`, `book/bible/style.md` exist.
- `book-check spine` runs (exit 0).
- `.sir/runs/env.json` exists.

## Step 3 — Hand off
Say what was created, then the path: **`/sir-book:spec`** (write the book's spec with you) → **`/sir-book:outline`** (bible + chapter plan, approved by you) → **`/sir-book:write`** (drafts the whole book, gate by gate) → **`/sir-book:compile`** → **`/sir:ship`**.
