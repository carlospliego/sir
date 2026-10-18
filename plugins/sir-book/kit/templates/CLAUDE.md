# {{name}}

An author's repo written with sir (`sir-book`): every book by this author lives here. The author owns the context and the specs; sir drafts, and independent agents judge.

## Map
- `author/` — the author: `author.md` (who they are, themes, lines they won't cross), `style.md` (voice and banned phrases for every book), `personas/` (the readers), `panel.yaml` (the reader panel). Only the author changes these (`/sir-book:init-author`).
- `series/<slug>/` — optional: a series' premise and its shared bible (characters, world, timeline, glossary).
- `books/<slug>/` — one book: `spec.md` (the author's spec, the definition of done; only the author changes it), `outline.yaml` (acts → chapters → beats), `bible/` (characters, world, timeline, threads, glossary, style; checked against the manuscript mechanically), `manuscript/ch-NN.md` (the text), `summaries/` (per-chapter continuity summaries), `feedback/` (reader-panel reports).
- `work/tasks/` — one contract per chapter (beats = acceptance criteria), numbered across all books.

## Rules
- No chapter starts before the previous one passed its gate (checks, quoted verification of every beat, review panel, bible sync, summary).
- Never name a person, place or object that is not in the bible; the bible-keeper adds new ones after each chapter.
- Never edit a book's `spec.md` or anything in `author/`; propose changes and let the author apply them.
- Never plan or draft content Claude can't write under Anthropic's usage policies (SPEC §5.9): write it the writable way (closed door, off the page, non-instructional) and say so.

## Commands
`/sir-book:init-author` (once) → `/sir-book:init-book "<title>"` → `/sir-book:outline` → `/sir-book:write` → `/sir-book:compile` → `/sir:ship`
