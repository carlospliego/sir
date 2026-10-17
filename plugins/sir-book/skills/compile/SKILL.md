---
name: compile
description: Compile the approved manuscript into manuscript/book.md (plus epub and docx when pandoc is installed) and produce the book receipt — words, chapters verified, gates passed, open warnings — ready for /sir:ship to open a pull request. Use when the user wants to compile, export, build or package the book.
argument-hint: ""
allowed-tools: Read, Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*)
---

# /sir-book:compile — manuscript → book files

Follow [conventions](../_shared/conventions.md).

1. `book loop get` → if `step` is not `final-passed`, say the final gate has not passed and offer `/sir-book:write` (which resumes into the final gate). Compile anyway only if the author explicitly asks, and say so in the report.
2. `book compile` → files written and formats skipped (with the reason, e.g. pandoc not installed).
3. `book receipt` → show words vs target, chapters verified, gates, open warnings.
4. Suggest `/sir:ship` — it commits on a ship branch and opens the PR; the receipt goes in the PR body.
