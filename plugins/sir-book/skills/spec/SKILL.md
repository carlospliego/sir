---
name: spec
description: Write or revise the book's spec with the author — premise, protagonist, stakes, ending, audience, length, POV, tense, voice, themes, must/never — then have independent reviewers check it is complete, consistent and checkable before the author approves it. The spec is the definition of done for the whole book. Use when the user wants to define, write, change or review the book's spec or premise.
argument-hint: "[--review-only]"
allowed-tools: Read, Glob, Grep, Write(book/spec.draft.md), Edit(book/spec.draft.md), Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*)
---

# /sir-book:spec — the author's spec

The spec is **the author's**. You interview, draft and review; the author decides. You never edit `book/spec.md` directly (the policy gate denies it) — you write `book/spec.draft.md`, and it replaces the spec only after the author approves.

Follow [conventions](../_shared/conventions.md).

## Step 1 — Start from what exists
Read `book/spec.md`. If it is still the template, interview (Step 2). If the author already wrote it (or passed `--review-only`), copy it to `book/spec.draft.md` and go to Step 3.

## Step 2 — Interview (one question at a time)
In this order, skipping anything already answered: title · genre and audience · premise (one paragraph) · protagonist (who, what they want, what they need, what is in the way) · stakes · how it ends · POV and tense · target length in words (suggest by genre; a short story ~6–10k, a novella ~20–40k, a novel ~70–100k) · voice and comparable books · themes · **must** (things the book must do) · **never** (things it must never do).
Offer a recommended answer with each question when the earlier answers make one obvious. Write the answers into `book/spec.draft.md` using the template's sections and frontmatter (`title`, `target_words`, `pov`, `tense`, `genre`, `audience`).

## Step 3 — Independent review
Run the **Skill** tool: `sir:review` with args `spec --paths book/spec.draft.md --yes`. It fans out the book kit's spec reviewers (completeness, consistency, checkability) and keeps only validated findings.
Present each validated finding with a concrete proposed fix. Ask the author, one finding at a time, to accept, change, or reject it. Apply accepted fixes to the draft.

## Step 4 — Author approval
Show the final draft (or a diff against the current spec). Ask once: **"Make this the book's spec?"** Only on an explicit yes: `book accept-spec` (it validates the frontmatter, backs up the old spec, and moves the draft into place). Then suggest `/sir-book:outline`.

## Guardrails
- Never write `book/spec.md` yourself, and never run `book accept-spec` without the author's explicit yes in this conversation.
- Never invent the ending, the protagonist's want, or a must/never — ask.
