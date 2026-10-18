---
name: init-author
description: Set up an author's repo for writing fiction books with sir, and capture who the author is — a structured interview (identity, voice and style, recurring themes, lines they won't cross, audience personas, reader panel and each reviewer's model) written to author/ only after the author approves. Initializes the sir core with the book kit on first run. Re-run to update the author context. Use when the user wants to start writing books, set up a book or author repo, describe themselves as an author, define their readers or personas, or change the reader panel.
argument-hint: "[--update-kit]"
allowed-tools: Read, Glob, AskUserQuestion, Write(.sir/runs/book/author-draft/**), Edit(.sir/runs/book/author-draft/**), Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*), Bash(git status*), Bash(git rev-parse*), Bash(git init*)
---

# /sir-book:init-author — the author's repo and context

The repo is the **author's**: every book they write lives in it (`books/<slug>/`), and `author/` holds what is true across all of them. Reviewers, the drafter and the reader panel read it. The author context is the author's: you interview and draft; you never write `author/` yourself (the policy gate denies it) — you write drafts under `.sir/runs/book/author-draft/`, and `book accept-author` applies them only after the author says yes.

Follow [conventions](../_shared/conventions.md).

## Step 1 — Initialize sir with the book kit (first run, or `--update-kit`)
If `.sir/config.yaml` is missing or `sir kit show` is not `book`: invoke the **Skill** tool with skill `sir:init` and args `--kit "${CLAUDE_PLUGIN_ROOT}/kit"` (add `--update-kit` if passed). The core vendors this plugin's kit into `.sir/kits/book/`, sets `kit: book`, takes the task prefix and checks from the kit, and scaffolds `author/` templates, `books/` and `CLAUDE.md` (never overwriting a file). If the Skill tool reports that `sir:init` does not exist, the sir core plugin is not enabled: tell the user to install/enable `sir` from the same marketplace and stop.

## Step 2 — Start from what exists
`book author-show` returns the current context (template or filled), the personas and the panel. On a re-run, show it and ask which rounds to redo; keep the rest.

## Step 3 — Structured interview (rounds)
Ask in **rounds of 1–4 questions** with AskUserQuestion — options for anything with natural choices (recommended option first, with the reason), free text through "Other" for everything personal. Anything the author already said in their message counts as answered; never ask it again. Rounds:
1. **Identity** — name and pen name; genres they write (multi-select + other); books written so far.
2. **Voice and style** — default POV and tense; prose register (spare / lyrical / conversational / ornate); sentence rhythm; moves they love; moves they hate; phrases they never want to see (these become the **Banned** list, checked mechanically in every book).
3. **Themes** — what their books keep returning to; what every book of theirs should leave the reader with.
4. **Lines** — content they won't write at any intensity (multi-select of common lines + other). These become every book's Nevers. Mention, once and plainly, that independently of their lines the books are written by Claude, so plots must stay within what Claude can write (SPEC §5.9: dark themes are fine; graphic sex, sexual content involving minors and real-world harm instructions are not) — the spec review checks every book for it.
5. **Readers** — 2–4 audience personas. For each: a name, age, what they read (2–3 comps), when and how they read, what makes them love a book, what makes them put one down, dealbreakers. Offer to propose personas from the genres and comps when the author has none in mind; they accept, edit or replace each.
6. **Reader panel** — the default reviewers (developmental editor *opus*, line editor *sonnet*, copy editor *haiku*, genre specialist *opus*, sensitivity & authenticity reader *opus*, acquisitions editor *sonnet*, plus one target reader per persona *sonnet*): which to keep (multi-select, all recommended), custom reviewers to add (e.g. a subject-matter expert: a title and what they read for), and whether to change any model (recommended: keep the defaults — opus where judgment is deepest, haiku for mechanical copy-editing).

## Step 4 — Draft, check, show
Write the drafts from the answers, using the templates' shapes (`book author-show` gives each template path):
- `.sir/runs/book/author-draft/author.md` — frontmatter `name`, `pen_name`, `genres`, `books_so_far`, `themes`, `lines`; then the sections.
- `.sir/runs/book/author-draft/style.md` — Voice, Moves I love, Moves I hate, Rules, **Banned** (one phrase per line).
- `.sir/runs/book/author-draft/personas/<id>.md` — one per persona (frontmatter `id`, `name`, `age`, `reads`; sections Who they are, What they love, What makes them put a book down, Dealbreakers).
- `.sir/runs/book/author-draft/panel.yaml` — the roster (`reviewers:` with `id`, `enabled`, `model`; custom reviewers also get `title` and `brief: author/panel/<id>.md`, whose brief you draft at `.sir/runs/book/author-draft/panel/<id>.md`), `persona_model`, `chunk_size`, `rounds: 1`.

Run `book author-check`; fix every error it reports in the drafts. Then show the author a compact summary of each file (not the raw files) and ask once: **"Write this as your author context?"** — options: *yes* (recommended) / *change something*.

## Step 5 — Apply on yes
Only on an explicit yes: `book accept-author` (validates again, backs up any existing `author/` files, moves the drafts into place). Verify: `book author-show` returns `name` set and the personas you wrote; `book-check spine` runs.

## Step 6 — Hand off
Say what was written, then the next step: **`/sir-book:init-book "<title>"`** for the first book (or the next one).

## Guardrails
- Never write anything under `author/` yourself, and never run `book accept-author` without the author's explicit yes in this conversation.
- Never invent the author's identity, lines or themes — ask. Personas you propose are proposals until the author accepts them.
