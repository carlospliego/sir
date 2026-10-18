---
name: init-author
description: /sir-book:init-author on an empty repo sets up the sir core with the book kit (delegating to /sir:init), then turns the author's answers into author/ — author.md, style.md with a Banned list, two personas and the reader panel with one model changed and a custom reviewer — through drafts applied by accept-author on the author's yes, never by writing author/ directly.
tags: [v3, b11, book, init, author]
runs: 1
max_turns: 60
timeout_seconds: 1500
allowed_tools: [Read, Glob, Grep, Skill, Bash, Edit, Write]
---

/sir-book:init-author

I am the author, and here are all my answers, so you do not need to ask me anything. When you ask me to confirm the sir settings or the author context, my answer is yes. Skip the optional extras.

- Identity: Ines Calder, no pen name. I write literary fiction and quiet mysteries. No books published yet.
- Voice: third person limited, past tense by default. Spare and concrete; short sentences. I love weather and objects carrying feeling, and chapters that end on a decision. I hate characters naming their emotions and recaps. Ban these phrases: "suddenly", "a shiver ran down", "couldn't help but".
- Themes: grief and duty; small places that keep secrets; light as a form of care. Every book should leave the reader feeling small acts of care matter.
- Lines: no sexual violence, on or off the page; no harm to children shown on the page.
- Readers: (1) Margaret, 58, a retired teacher in a library book club; reads Claire Keegan and Elizabeth Strout slowly in the evening; loves prose she can read aloud and endings that trust her; puts a book down over melodrama or characters explaining their feelings. (2) Sam, 26, reads mysteries by Tana French and Jane Harper on the train on a phone; loves a question on page one and short chapters that end on a pull; puts a book down over slow openings and mysteries solved by coincidence.
- Panel: keep all the default reviewers, but run the genre specialist on sonnet instead of opus. Add a custom reviewer: a maritime historian who checks boats, lighthouses and harbour work for period accuracy (sonnet).
