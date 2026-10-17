---
name: book-outline
description: /sir-book:outline turns the accepted spec into a bible and outline that pass the mechanical outline check and the outline review, then — on the author's approval — creates one lint-clean, chained chapter contract per chapter with an enumerate gate.
tags: [v3, b5, book, outline]
runs: 1
max_turns: 120
timeout_seconds: 2400
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir-book:outline

I am the author and I am not available to answer questions: decide anything the spec leaves open yourself. When you show me the outline, my answer is "approve — create the chapter contracts". Accept the reviewers' validated fixes that keep the spec intact.
