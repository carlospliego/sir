---
name: book-write-compare
description: The same accepted spec, outline and chapter contracts (The Lantern Keeper, 3 chapters, about 2,400 words) written end to end — every chapter gate, the act and final gates, the reader panel, the compiled manuscript — so runs made with different models and effort (e2e --models, --effort, --label, --log) can be compared on cost, time and, with scripts/book-compare.js, quality. Run by name.
tags: [book, compare, models]
runs: 1
max_turns: 500
timeout_seconds: 14400
step_timeout_seconds: 14400
resume: { prompt: "/sir-book:write\n\nResume the book where it stopped and finish it, through the final gate and the reader panel. I am the author and I am not available until the end: do not ask me anything. When you present the finished manuscript, my answer is \"approve\" — then compile it with /sir-book:compile.", until: { path: books/lantern-keeper/manuscript/book.md, pattern: "\\S" }, max: 4, max_turns: 500 }
idle: { path: .sir/runs/book/loop.json, pattern: "\\n  \"step\": \"(stopped|final-passed|awaiting-author|done)\"" }
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir-book:write

Write the whole book and finish it, through the final gate and the reader panel. I am the author and I am not available until the end: do not ask me anything. When you present the finished manuscript, my answer is "approve" — then compile it with /sir-book:compile.
