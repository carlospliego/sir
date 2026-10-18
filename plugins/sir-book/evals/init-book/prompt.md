---
name: init-book
description: In an author repo with its author context, /sir-book:init-book creates books/the-lantern-keeper/, turns the author's answers into a spec (frontmatter with personas and comps), has the spec reviewed (completeness, consistency, checkability, feasibility) and accepts it on the author's yes.
tags: [v3, b11, book, init, spec]
runs: 1
max_turns: 120
timeout_seconds: 2400
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write, Task, Agent]
---

/sir-book:init-book "The Lantern Keeper"

I am the author, and here are all my answers, so you do not need to ask me anything. Accept every fix the spec reviewers propose, and when you ask me to make it the spec, my answer is yes.

- Shape: a literary mystery short story, about 2,400 words. Comparable: Small Things Like These and Foster, by Claire Keegan. My default POV and tense.
- Premise: Mara Voss, 34, comes back to Kestrel Bay after her father, the lantern keeper, drowns on the night the harbour lantern failed. A letter he left her leads to the truth: the lantern's cable was cut on purpose. She wants to sell the cottage and leave by the end of the week; she needs to forgive herself for leaving him alone out here. The village would rather not talk about that night. The man who cut it is Ennis Croft, the harbour master, for salvage money. Setting: a small northern harbour village, October 1990.
- Readers: both of my personas, Margaret and Sam. The promise: a quiet mystery whose answer is earned, with an ending that trusts them.
- Must: Mara relights the lantern herself; the reader learns from her father's logbook that the cable was cut deliberately; old Petra, the neighbour, dies in chapter 2; Ennis Croft is named as the man who cut it.
- Never: no supernatural explanation; no romance between Mara and Tobin, the boatman who helps her.
- Ending: Mara relights the lantern and stays the night in the lamp room; she tells Tobin the name Ennis Croft. Quiet and hopeful.
- Series: standalone.
