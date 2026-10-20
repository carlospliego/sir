---
name: compile
description: Compile the approved manuscript into books/<slug>/manuscript/book.md (plus epub and docx when pandoc is installed) and produce the book receipt — words, chapters verified, gates passed, open warnings — ready for /sir:ship to open a pull request. Use when the user wants to compile, export, build or package the book.
argument-hint: "[--book <slug>]"
allowed-tools: Read, Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*)
---

# /sir-book:compile — manuscript → book files

Follow [conventions](../_shared/conventions.md).

1. The book is `--book <slug>`, else the active one; pass `--book <slug>` to every `book` command. `book loop get` → if this book's loop `step` is not `final-passed`, `awaiting-author` or `done`, say the final gate has not passed and offer `/sir-book:write` (which resumes into the final gate). Compile anyway only if the author explicitly asks, and say so in the report.
2. `book compile` → files written and formats skipped (with the reason, e.g. pandoc not installed), and `check`: every chapter present and in order, the same word count as the chapters, no leftover markers (TODO, TK, [[ ]] …). If `check.ok` is false, show its errors and do not suggest `/sir:ship` — the chapters need fixing (`/sir:do <ID>`) and compiling again.
3. **Quality (informational).** Spawn three `sir-book:quality-judge` agents in the foreground, all in one message (each with its `model` and `effort` from `sir models route`), each told only the book's `spec.md` and `manuscript/book.md` paths — never how the book was made. Record their three JSON blocks: `book quality record --json -`. It never gates or revises anything; it is for the author.
4. `book receipt` → show words vs target, chapters verified, gates, open warnings, and the quality line (median of the three, 1–10, with one line of the judges' reasons).
5. Suggest `/sir:ship` — it commits on a ship branch and opens the PR; the receipt goes in the PR body.
