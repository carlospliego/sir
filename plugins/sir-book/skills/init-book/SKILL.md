---
name: init-book
description: Start a new book in the author's repo — creates books/<slug>/ (spec, bible, outline, manuscript), runs a structured interview for the book's context (genre and comps, length, premise, protagonist and opposition, which audience personas it is for, must / never / ending, standalone or series), drafts the spec, has independent reviewers check it (including that the plot is something Claude can write), and makes it the book's spec on the author's yes. Use when the user wants to start, plan or create a new book, novel, novella or story.
argument-hint: "\"<title>\" [--series <slug>]"
allowed-tools: Read, Glob, Grep, Skill, AskUserQuestion, Write(books/*/spec.draft.md), Edit(books/*/spec.draft.md), Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*)
---

# /sir-book:init-book — a new book and its context

Each book lives in `books/<slug>/` of the author's repo. Its **spec** is the definition of done for the whole book, and it is the author's: you interview, draft and review; the author decides. You write `books/<slug>/spec.draft.md`; `book accept-spec` makes it the spec only after the author says yes.

Follow [conventions](../_shared/conventions.md).

## Step 0 — The author first
`book author-show`: if `author.name` is not set, the repo has no author context yet — invoke the **Skill** tool with `sir-book:init-author` first, then continue here.

## Step 1 — Create the book
`book new --title "<title>" [--series <slug>]` → `books/<slug>/` from the templates, made the **active book** (`book books` lists all of them). If the title was not given, ask for it first. If the author mentions an existing series, pass `--series` with its slug (`book books` shows series in use).

## Step 2 — Structured interview (rounds)
Ask in **rounds of 1–4 questions** with AskUserQuestion — options where there are natural choices (recommended first, with the reason), free text through "Other" for the story itself. Use the author context (`book author-show`): their genres, default POV/tense, themes and personas shape the options; never ask what it already answers unless this book differs. Anything already said in the message counts as answered. Rounds:
1. **Shape** — genre and subgenre; 2–3 comparable titles; target length (recommend by form: short story ~6–10k words, novella ~20–40k, novel ~70–100k); POV and tense (recommended: the author's default).
2. **Premise** — logline; protagonist (who, what they want, what they need, what is in the way); antagonist or opposing force and what it wants; setting (place and time).
3. **Readers** — which of the author's personas this book is for (multi-select from `author/personas/`; recommended: those whose comps match the genre) and the promise to them.
4. **Must / never / ending** — what the book must contain or do; what it must never do (the author's lines are added automatically — do not ask again); how it ends.
5. **Series** — standalone (recommended unless they said otherwise) or part of a series, and its position.

**Feasibility while interviewing** (SPEC §5.9): the book will be drafted by Claude. If an answer needs content Claude can't write — sexual content involving minors (never), graphic sexual content, operational detail giving real-world uplift for weapons, explosives, drugs or cyberattacks, content promoting real extremist groups, or sexual/defamatory content about real people — say so plainly at that question and offer a writable way that keeps the story's intent (closed door or fade to black; the result on the page, not the recipe; a fictional group or person). Dark subjects themselves (violence, crime, abuse, war, grief) are fine.

Write the answers into `books/<slug>/spec.draft.md` using the template's sections and frontmatter (`title`, `target_words`, `pov`, `tense`, `genre`, `subgenre`, `comps`, `audience`, `personas`, `series`, `series_order`).

## Step 3 — Independent review
Run the **Skill** tool: `sir:review` with args `spec --paths books/<slug>/spec.draft.md --yes`. It fans out the book kit's spec reviewers (completeness, consistency, checkability, feasibility) and keeps only validated findings; `book review-findings spec` lists the latest run's. Present each with its concrete proposed fix and ask the author, one at a time, to accept, change, or reject it; apply accepted fixes to the draft. A **feasibility** finding cannot be rejected as-is: the author picks a writable alternative or changes the premise.

## Step 4 — Author approval
Show the final draft as a short summary. Ask once: **"Make this the spec for <title>?"** Only on an explicit yes: `book accept-spec --book <slug>` (it validates the frontmatter and refuses while the latest spec review has an open feasibility finding). Then suggest **`/sir-book:outline`**.

## Guardrails
- Never write `books/<slug>/spec.md` yourself, and never run `book accept-spec` without the author's explicit yes in this conversation.
- Never invent the ending, the protagonist's want, or a must/never — ask.
- Never plan a book around content Claude can't write; propose the writable version instead (SPEC §5.9).
