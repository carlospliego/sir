---
name: book-init
description: /sir-book:init on an empty repo delegates to the core's /sir:init with the book kit, which vendors the kit, configures the chapter checks and CH prefix, scaffolds the book tree, and verifies it on disk.
tags: [v3, b3, book, init]
runs: 1
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write]
---

/sir-book:init

I am the author. When you ask me to confirm the proposed settings, my answer is yes — use them as proposed. Skip the optional extras.
