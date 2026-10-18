---
name: book-compile
description: /sir-book:compile assembles the approved manuscript into books/lantern-keeper/manuscript/book.md (plus epub/docx when pandoc exists, or says why not) and presents the book receipt.
tags: [v3, b8, book, compile]
runs: 1
max_turns: 30
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Bash]
---

/sir-book:compile
