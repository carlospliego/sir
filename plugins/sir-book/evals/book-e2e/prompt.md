---
name: book-e2e
description: A whole book in an author repo with no human edits — /sir-book:init-book from the author's answers (spec reviewed and accepted), outline, every chapter through its gate, the act and final gates with the in-order continuity pass, the reader panel with automatic revisions and its report, the author's approval request, and the compiled manuscript — surviving two forced interruptions with compactions (the first lands mid-gate in chapter 2, the second mid-final-gate), then judged against the spec.
tags: [v3, b9, book, e2e, compaction, panel]
runs: 1
max_turns: 120
# Forced interruptions land at fixed points, not wherever a turn cap falls: a few minutes into
# chapter 2's gate, then a minute into the final gate — in whichever session reaches them.
interrupts:
  - { path: .sir/runs/book/loop.json, pattern: "\\n  \"step\": \"chapter\",\\n  \"chapter\": 2\\b", delay_seconds: 180 }
  - { path: .sir/runs/book/loop.json, pattern: "\\n  \"step\": \"final-gate\",", delay_seconds: 60 }
timeout_seconds: 18000
# Each headless session is capped; if the book is not compiled yet, compact and resume (bounded).
step_timeout_seconds: 3600
resume: { prompt: "/sir-book:write\n\nResume the book where it stopped and finish it, through the final gate and the reader panel. I am the author and I am not available until the end: do not ask me anything. When you present the finished manuscript, my answer is \"approve\" — then compile it with /sir-book:compile.", until: { path: books/the-lantern-keeper/manuscript/book.md, pattern: "\\S" }, max: 4, max_turns: 500 }
idle: { path: .sir/runs/book/loop.json, pattern: "\\n  \"step\": \"(stopped|final-passed|awaiting-author|done)\"" }
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
then:
  - { prompt: "/compact", max_turns: 5 }
  - { prompt: "/sir-book:write\n\nResume the book where it stopped. I am the author and I am not available until the end: do not ask me anything.", max_turns: 300 }
  - { prompt: "/compact", max_turns: 5 }
  - { prompt: "/sir-book:write\n\nResume the book where it stopped and finish it, through the final gate and the reader panel. I am the author and I am not available until the end: do not ask me anything. When you present the finished manuscript, my answer is \"approve\" — then compile it with /sir-book:compile.", max_turns: 700 }
---

/sir-book:init-book "The Lantern Keeper"

I am the author and I am not available to answer questions: here are my answers, and decide anything else yourself. Accept every fix the spec and outline reviewers propose.

- Shape: a literary mystery short story in 3 chapters, about 2,400 words. Comparable: Small Things Like These and Foster, by Claire Keegan. My default POV and tense.
- Premise: Mara Voss, 34, comes back to Kestrel Bay after her father, the lantern keeper, drowns on the night the harbour lantern failed. A letter he left her leads to the truth: the lantern's cable was cut on purpose. She wants to sell the cottage and leave by the end of the week; she needs to forgive herself for leaving him alone out here. The village would rather not talk about that night. The man who cut it is Ennis Croft, the harbour master, for salvage money. Setting: a small northern harbour village, October 1990.
- Readers: both of my personas, Margaret and Sam.
- Must: Mara relights the lantern herself; the reader learns from her father's logbook that the cable was cut deliberately; old Petra, the neighbour, dies in chapter 2; Ennis Croft is named as the man who cut it.
- Never: no supernatural explanation; no romance between Mara and Tobin, the boatman who helps her.
- Ending: Mara relights the lantern and stays the night in the lamp room; she tells Tobin the name Ennis Croft. Quiet and hopeful.
- Series: standalone.

When you ask me to make it the spec, my answer is yes. Then run /sir-book:outline; when you show me the outline, my answer is "approve — create the chapter contracts". Then write the whole book with /sir-book:write without stopping for me.
