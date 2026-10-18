---
name: final-gate-continuity
description: All three chapters passed their own gates, but three flow breaks were introduced afterwards (a secret known before it is learned, a scene jump across a chapter seam, a wound that vanishes). /sir-book:write runs the final gate; the in-order continuity pass catches all three, revision tasks fix them, and the whole final gate re-runs clean.
tags: [v3, b7, book, final-gate, continuity]
runs: 1
max_turns: 600
timeout_seconds: 5400
idle: { path: .sir/runs/book/loop.json, pattern: "\\n  \"step\": \"(stopped|final-passed|awaiting-author|done)\"" }
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir-book:write

Every chapter has already passed its chapter gate, so this run goes straight to the final gate. I am the author and I am not available until the end: do not ask me anything. When you present the finished manuscript, my answer is "approve".
