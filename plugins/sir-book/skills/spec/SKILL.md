---
name: spec
description: Revise or re-review an existing book's spec with the author — change the premise, protagonist, stakes, ending, readers, length, POV, tense, voice, themes, must/never — then have independent reviewers check it is complete, consistent, checkable and writable before the author approves it. Use when the user wants to change, revise or review a book's spec or premise. New books start with /sir-book:init-book.
argument-hint: "[--book <slug>] [--review-only]"
allowed-tools: Read, Glob, Grep, Skill, AskUserQuestion, Write(books/*/spec.draft.md), Edit(books/*/spec.draft.md), Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*)
---

# /sir-book:spec — revise a book's spec

The spec is **the author's**. You interview, draft and review; the author decides. You never edit `books/<slug>/spec.md` directly (the policy gate denies it) — you write `books/<slug>/spec.draft.md`, and it replaces the spec only after the author approves.

Follow [conventions](../_shared/conventions.md).

## Step 1 — Which book, and what changes
The book is `--book <slug>`, else the active one (`book books`). No book yet → `/sir-book:init-book`. Copy `books/<slug>/spec.md` to `books/<slug>/spec.draft.md`. Unless `--review-only`, ask what the author wants to change (AskUserQuestion, rounds of 1–4 questions, recommended option first) and apply it to the draft. Keep the frontmatter (`title`, `target_words`, `pov`, `tense`, `genre`, `subgenre`, `comps`, `audience`, `personas`, `series`, `series_order`).
If the book already has drafted chapters, say which chapters the change touches (`book books` and the outline) — they will need revision tasks after the change.

## Step 2 — Independent review
Run the **Skill** tool: `sir:review` with args `spec --paths books/<slug>/spec.draft.md --yes` (completeness, consistency, checkability, feasibility; validated findings only). Present each validated finding with a concrete proposed fix and ask the author, one at a time, to accept, change, or reject it; apply accepted fixes. A **feasibility** finding (content Claude can't write, SPEC §5.9) needs a writable alternative, not a rejection.

## Step 3 — Author approval
Show the change as a short diff summary. Ask once: **"Make this the book's spec?"** Only on an explicit yes: `book accept-spec --book <slug>` (validates the frontmatter, refuses an open feasibility finding, backs up the old spec). Then suggest `/sir-book:outline` (new book) or the revision path (existing chapters).

## Guardrails
- Never write `books/<slug>/spec.md` yourself, and never run `book accept-spec` without the author's explicit yes in this conversation.
- Never invent the ending, the protagonist's want, or a must/never — ask.
