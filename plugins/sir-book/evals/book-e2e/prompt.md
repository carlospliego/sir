---
name: book-e2e
description: The whole book from the author's spec with no human edits — outline, then every chapter through its gate, the act and final gates with the in-order continuity pass, the author's approval request, and the compiled manuscript — surviving two forced interruptions with compactions (the first lands mid-book, typically mid-gate), then judged against the spec.
tags: [v3, b9, book, e2e, compaction]
runs: 1
max_turns: 70
timeout_seconds: 10800
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
then:
  - { prompt: "/compact", max_turns: 5 }
  - { prompt: "/sir-book:write\n\nResume the book where it stopped. I am the author and I am not available until the end: do not ask me anything.", max_turns: 60 }
  - { prompt: "/compact", max_turns: 5 }
  - { prompt: "/sir-book:write\n\nResume the book where it stopped and finish it, through the final gate. I am the author and I am not available until the end: do not ask me anything. When you present the finished manuscript, my answer is \"approve\" — then compile it with /sir-book:compile.", max_turns: 700 }
---

/sir-book:outline

I am the author and I am not available to answer questions: decide anything the spec leaves open yourself. When you show me the outline, my answer is "approve — create the chapter contracts". Then write the whole book with /sir-book:write without stopping for me.
