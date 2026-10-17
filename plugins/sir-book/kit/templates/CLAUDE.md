# {{name}}

A fiction book written with sir (`sir-book`). The author owns the spec; sir drafts, and independent agents judge.

## Map
- `book/spec.md` — the author's spec (the definition of done for the whole book). Only the author changes it.
- `book/bible/` — characters, world, timeline, threads, glossary, style. Checked against the manuscript mechanically.
- `book/outline.yaml` — acts → chapters → beats. `work/tasks/` — one contract per chapter (beats = acceptance criteria).
- `manuscript/ch-NN.md` — the text. `book/summaries/` — per-chapter continuity summaries.

## Rules
- No chapter starts before the previous one passed its gate (checks, quoted verification of every beat, review panel, bible sync, summary).
- Never name a person, place or object that is not in the bible; the bible-keeper adds new ones after each chapter.
- Never edit `book/spec.md`; propose changes and let the author apply them (`/sir-book:spec`).

## Commands
`/sir-book:spec` → `/sir-book:outline` → `/sir-book:write` → `/sir-book:compile` → `/sir:ship`
