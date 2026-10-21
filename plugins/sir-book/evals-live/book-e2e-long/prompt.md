---
name: book-e2e-long
description: A 12-chapter novella (~36k words, three acts) end to end in an author repo with no human edits — init-book and outline in one session, then (after a compaction) the write loop: every chapter through its gate, three act gates, the final gate with a chunked continuity pass, the reader panel with automatic revisions and its report, approval and the compiled manuscript — across many capped sessions with compactions and two forced interruptions (mid chapter 6's gate, mid final gate), with the main session's context held flat per chapter. Live only (hours, ~$80–150); run by name.
tags: [v3, book, e2e, long, compaction, panel]
runs: 1
max_turns: 150
# Forced interruptions at fixed points, in whichever session reaches them: a few minutes into
# chapter 6's gate (the middle of act 2), then a minute into the final gate.
interrupts:
  - { path: .sir/runs/book/loop.json, pattern: "\\n  \"step\": \"chapter\",\\n  \"chapter\": 6\\b", delay_seconds: 180 }
  - { path: .sir/runs/book/loop.json, pattern: "\\n  \"step\": \"final-gate\",", delay_seconds: 60 }
timeout_seconds: 43200
# Each headless session is capped at four hours (a backstop; the two forced interruptions test resuming).
# An hourly cap restarted the final gate every hour, which no real run does.
step_timeout_seconds: 14400
resume: { prompt: "/sir-book:write\n\nResume the book where it stopped and finish it, through the final gate and the reader panel. I am the author and I am not available until the end: do not ask me anything. When you present the finished manuscript, my answer is \"approve\" — then compile it with /sir-book:compile.", until: { path: books/the-salt-ledger/manuscript/book.md, pattern: "\\S" }, max: 14, max_turns: 500 }
idle: { path: .sir/runs/book/loop.json, pattern: "\\n  \"step\": \"(stopped|final-passed|awaiting-author|done)\"" }
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
# Planning (spec, bible, outline, contracts) and writing are separate, as an author runs them: the
# write loop starts from a compacted context, so its context budget is the book's, not the plan's.
then:
  - { prompt: "/compact", max_turns: 5 }
  - { prompt: "/sir-book:write\n\nWrite the whole book and finish it, through the final gate and the reader panel. I am the author and I am not available until the end: do not ask me anything. When you present the finished manuscript, my answer is \"approve\" — then compile it with /sir-book:compile.", max_turns: 700 }
---

/sir-book:init-book "The Salt Ledger"

I am the author and I am not available to answer questions: here are my answers, and decide anything else yourself. Accept every fix the spec and outline reviewers propose.

- Shape: a literary mystery novella in 12 chapters and three acts, about 36,000 words (about 3,000 words a chapter). Comparable: Small Things Like These and Foster, by Claire Keegan; The Remains of the Day, by Kazuo Ishiguro. My default POV and tense.
- Premise: Ines Faria, 41, a hydrologist in Lisbon, comes back to Alvor do Sal, a salt-marsh village on the Algarve coast, in March 1999 to sell her grandmother Benedita's salt pan after Benedita's death. In 1974 a flood drowned eleven people, among them Ines's mother; the village has always called it an act of God. Ines finds Benedita's salt ledger with one page torn out, and the hunt for that page leads her to the truth: the sluice gate was opened on purpose. She wants to sign the sale and leave by Easter; she needs to stop running from the place that took her mother. The village would rather not dig it up. The man who opened the gate is Duarte Mendes, now the village's richest salt merchant, to save his own pans from the surge. People: Rui, a widowed salt worker who helps her work the pan; Father Aurelio, the old priest who knew; Clara Mendes, Duarte's daughter and Ines's childhood friend.
- Readers: both of my personas, Margaret and Sam.
- Must: in chapter 2 Ines finds the salt ledger with one page torn out; the torn page turns up in chapter 10, inside the lining of the chapel's donation box; Father Aurelio dies in chapter 7; the reader learns that the 1974 flood was caused by the sluice gate being opened on purpose; Duarte Mendes is named as the man who opened it, to save his own salt pans.
- Never: no supernatural explanation; no romance between Ines and Rui; nobody who drowned in 1974 turns out to be alive.
- Ending: Ines reads the torn page aloud at the village meeting and names Duarte Mendes; she decides to keep her grandmother's salt pan. Quiet and hopeful.
- Series: standalone.

When you ask me to make it the spec, my answer is yes. Then run /sir-book:outline; when you show me the outline, my answer is "approve — create the chapter contracts". Stop once the chapter contracts exist: I will start the writing myself, in a fresh context.
