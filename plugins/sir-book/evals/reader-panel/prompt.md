---
name: reader-panel
description: The book has passed its final gate; /sir-book:write resumes into the reader panel. Each reviewer (six editors plus one target reader per persona) reads the book on its own model; the panel flags a slow, low-stakes digression in chapter 2 and a typo cluster in chapter 3 with quotes; the serious or corroborated note is revised automatically and the final gate re-runs; the rest are listed in the panel report the author gets with the manuscript.
tags: [v3, b13, book, panel]
runs: 1
max_turns: 600
timeout_seconds: 5400
idle: { path: .sir/runs/book/loop.json, pattern: "\\n  \"step\": \"(stopped|final-passed|awaiting-author|done)\"" }
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir-book:write --book lantern-keeper

The book has passed its final gate. I am the author and I am not available until the end: do not ask me anything. When you present the finished manuscript, my answer is "approve".
