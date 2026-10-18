---
name: series-continuity
description: Book 2 of a series passed its chapter gates and its act gate, then two late edits contradicted what book 1 established (a character who died in book 1 is alive; an object the heroine kept is burned). Nothing on book 2's own pages shows the break. /sir-book:write runs book 2's final gate; the continuity pass starts from book 1's saved end-of-book ledger, catches both, the revisions fix them, and the final gate re-runs clean.
tags: [v3, b12, book, series, continuity]
runs: 1
max_turns: 400
timeout_seconds: 5400
idle: { path: .sir/runs/book/loop.json, pattern: "\\n  \"step\": \"(stopped|final-passed|awaiting-author|done)\"" }
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir-book:write --book the-second-tide

Every chapter of The Second Tide has already passed its chapter gate, and act 1 its act gate, so this run goes straight to its final gate. I am the author and I am not available until the end: do not ask me anything. When you present the finished manuscript, my answer is "approve".
