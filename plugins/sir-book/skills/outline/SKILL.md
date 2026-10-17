---
name: outline
description: Turn the approved book spec into a story bible (characters, world, timeline, threads, glossary, style) and a chapter-by-chapter outline with beats, word ranges, POV and planted/paid threads; check it mechanically and with independent outline reviewers; then, after the author approves, create one chapter contract per chapter (beats become acceptance criteria). Use when the user wants to outline, plan or structure the book, or after /sir-book:spec.
argument-hint: "[--revise]"
allowed-tools: Read, Glob, Grep, Write(book/outline.yaml), Edit(book/outline.yaml), Write(book/bible/*), Edit(book/bible/*), Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*)
---

# /sir-book:outline — bible, outline, chapter contracts

Follow [conventions](../_shared/conventions.md). The spec (`book/spec.md`) is the source of truth; if it is still the template, stop and suggest `/sir-book:spec`.

## Step 1 — Bible
From the spec, write the starting bible in `book/bible/` (keep each file's shape; see the comments in it):
- `characters.yaml` — every named character with `id`, `name`, `aliases`, and the physical facts you fix now (`eyes`, `hair`, `age`, …) so the checks can hold the manuscript to them.
- `world.yaml` — places, objects, institutions. `glossary.yaml` — invented terms (+ `forbid:` likely misspellings).
- `threads.yaml` — every setup the book will pay off: `{id, title, planted, due}` (`paid` stays empty until a chapter pays it).
- `timeline.yaml` — leave events for the chapters (the bible-keeper adds them), unless the spec fixes dates.
- `style.md` — voice and rules from the spec; extend the **Banned** list with the genre's clichés.

## Step 2 — Outline
Write `book/outline.yaml`: `title`, `target_words`, `acts` (`{n, title, chapters: [..]}`), and `chapters` — each `{n, title, words: [min, max], pov, plants: [thread ids], pays: [thread ids], beats: [..]}`.
- **Beats are observable events on the page** ("Mara burns the letter unread"), never effects ("the reader feels dread"). 2–6 per chapter. They become the chapter's acceptance criteria.
- Every spec promise, must and never needs a home: a beat that delivers it, or a constraint that protects it.
- Word ranges should sum to the spec's target (±15%).

## Step 3 — Mechanical check
`book outline-check`. Fix every error (unplanted or unpaid threads, POV ids not in the bible, ranges that miss the target, chapters outside acts) and re-run until `ok: true`.

## Step 4 — Independent review
Run the **Skill** tool: `sir:review` with args `outline --paths book/outline.yaml,book/bible,book/spec.md --yes`. Present validated findings with proposed fixes; apply the ones the author accepts; re-run Step 3.

## Step 5 — Author approval → chapter contracts
Show the outline compactly (acts → chapters → beats, word ranges, threads). Ask once: **"Approve this outline and create the chapter contracts?"** On yes:
1. `book contracts` → `{prefix, contracts}`.
2. `sir task import --json -` with `{"tasks": <contracts>}` → it returns `{key → id}` (idempotent; already-imported keys are skipped).
3. `book set-tasks --json '<the key → id map>'` records the ids in the outline.
4. `sir task validate <id>` for each new id — every contract must lint clean.
Then suggest `/sir-book:write`.

## Guardrails
- Never edit `book/spec.md`. If the outline needs a spec change, propose it and send the author to `/sir-book:spec`.
- Never create contracts before the author approves the outline.
