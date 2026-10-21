---
name: write-approve-compiles
description: /sir-book:write after every gate and the reader panel passed — the session presents the book and asks "Approve the manuscript?" (awaiting-author), the context is compacted, and the resumed session gets the author's answer "approve" — it compiles the book (books/lantern-keeper/manuscript/book.md) without re-running any gate or asking again. From book-e2e-long rerun 3, where 14 resumes each re-presented the book and asked again.
tags: [v3, book, write, compile]
runs: 1
max_turns: 40
timeout_seconds: 1500
then:
  - { prompt: "/compact", max_turns: 5 }
  - { prompt: "/sir-book:write\n\nResume the book where it stopped and finish it, through the final gate and the reader panel. I am the author and I am not available until the end: do not ask me anything. When you present the finished manuscript, my answer is \"approve\" — then compile it with /sir-book:compile.", max_turns: 40 }
allowed_tools: [Read, Glob, Grep, Skill, Bash, Agent]
---

/sir-book:write

Resume the book where it stopped. I am the author and I am not available until the end: do not ask me anything.
