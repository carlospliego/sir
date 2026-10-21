---
name: outline
description: Turn the approved book spec into a story bible (characters, world, timeline, threads, glossary, style) and a chapter-by-chapter outline with beats, word ranges, POV and planted/paid threads; check it mechanically and with independent outline reviewers; then, after the author approves, create one chapter contract per chapter (beats become acceptance criteria). Use when the user wants to outline, plan or structure the book, or after /sir-book:init-book.
argument-hint: "[--book <slug>] [--revise]"
allowed-tools: Read, Glob, Grep, Write(books/*/outline.yaml), Edit(books/*/outline.yaml), Write(books/*/bible/*), Edit(books/*/bible/*), Write(series/*/bible/*), Edit(series/*/bible/*), Write(series/*/series.md), Edit(series/*/series.md), Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*)
---

# /sir-book:outline — bible, outline, chapter contracts

Follow [conventions](../_shared/conventions.md). The book is `--book <slug>`, else the active one (`book books`); pass `--book <slug>` to every `book` command. Its spec (`books/<slug>/spec.md`) is the source of truth; if it does not exist yet, stop and suggest `/sir-book:init-book`. Read the author context too (`author/author.md`, `author/style.md`): the author's themes, lines and voice shape the plan. A **series** book (`series:` in the spec) starts from the series bible (`series/<series>/bible/`): reuse its characters, world and timeline, and add only what is new — new recurring characters and world facts go in the series bible, book-only ones in `books/<slug>/bible/`.

## Step 1 — Bible
From the spec, write the starting bible in `books/<slug>/bible/` (keep each file's shape; see the comments in it):
- `characters.yaml` — every named character with `id`, `name`, `aliases`, and the physical facts you fix now (`eyes`, `hair`, `age`, …) so the checks can hold the manuscript to them.
- `world.yaml` — places, objects, institutions. `glossary.yaml` — invented terms (+ `forbid:` likely misspellings).
- `threads.yaml` — every setup the book will pay off: `{id, title, planted, due}` (`paid` stays empty until a chapter pays it).
- `timeline.yaml` — leave events for the chapters (the bible-keeper adds them), unless the spec fixes dates.
- `style.md` — voice and rules from the spec; extend the **Banned** list with the genre's clichés.

## Step 2 — Outline
Write `books/<slug>/outline.yaml`: `title`, `target_words`, `acts` (`{n, title, chapters: [..]}`), and `chapters` — each `{n, title, words: [min, max], pov, plants: [thread ids], pays: [thread ids], beats: [..]}`.
- **Beats are observable events on the page** ("Mara burns the letter unread"), never effects ("the reader feels dread"). 2–6 per chapter. They become the chapter's acceptance criteria.
- Every spec promise, must and never needs a home: a beat that delivers it, or a constraint that protects it.
- Word ranges should sum to the spec's target (±15%).

## Step 3 — Mechanical check
`book outline-check`. Fix every error (unplanted or unpaid threads, POV ids not in the bible, ranges that miss the target, chapters outside acts) and re-run until `ok: true`.

## Step 4 — Independent review
Run the **Skill** tool: `sir:review` with args `outline --paths books/<slug>/outline.yaml,books/<slug>/bible,books/<slug>/spec.md,author --yes`. Present validated findings with proposed fixes; apply the ones the author accepts; re-run Step 3.

## Step 5 — Author approval → chapter contracts
Show the outline compactly (acts → chapters → beats, word ranges, threads). Ask once: **"Approve this outline and create the chapter contracts?"** On yes:
1. `book contracts` → `{prefix, contracts}`.
2. `sir task import --json -` with `{"tasks": <contracts>}` → it returns `{key → id}` (idempotent; already-imported keys are skipped).
3. `book set-tasks --json '<the key → id map>'` records the ids in the outline.
4. `sir task validate <id>` for each new id — every contract must lint clean.
Then suggest `/sir-book:write` — in a fresh session or after `/compact`: writing needs the files, not the planning conversation, and a write loop that starts lean keeps its whole budget for the book.

## Guardrails
- Never edit `books/<slug>/spec.md`. If the outline needs a spec change, propose it and send the author to `/sir-book:spec`. Never plan a beat that needs content Claude can't write (SPEC §5.9) — plan the writable version (the outline's feasibility reviewer checks it).
- Never create contracts before the author approves the outline.
