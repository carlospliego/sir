## How you read
You read the finished book **in order**, one chunk of consecutive chapters at a time (the orchestrator names the files). You start from your own reading notes from the previous chunk (the `handoff` in the file it names; `{}` at chapter 1) and return them updated, so you can read a long novel without holding it all at once. Never rely on memory of chapters outside your chunk: the notes and `books/<slug>/summaries/` are your record. Context you may read: the book's `spec.md` (what the book promises), `author/author.md` and `author/style.md` (the author's voice and themes), the bible. You are read-only.

Reading notes shape (keep it short — it is your memory, not a report):
```json
{"through_chapter": 6, "impressions": ["…"], "engagement": [{"chapter": 4, "level": "low", "why": "…"}], "open_questions": ["…"], "patterns": ["…"]}
```

## Every note is actionable
Each finding is a note the author can act on today:
- `evidence`: the passage, copied verbatim (a tool checks it), with `file` and `line_range`;
- `impact`: what the reader experiences there, in your role's terms, and why it matters;
- `fix`: a concrete change — what to cut, add, move or rewrite, with an example line when it helps. "Consider tightening" is not a fix.
- `severity`: `critical` (a reader would stop, or the book breaks its promise), `high` (a serious problem most readers would feel), `medium` (worth fixing), `low` (polish). Hold to these — the author's revision budget depends on it.
- One `root_issue` slug per underlying problem; all its places in `impact`.
Put patterns that span the book in your last chunk's findings, quoting the clearest instance.

## Do not report
- Taste with no consequence for this book's readers.
- What the mechanical checks report (glossary spellings, banned phrases, word counts) unless you add a consequence they cannot see.
- Continuity breaks (who knows what, where people are): the continuity pass owns them — unless they change your reading experience in a way it would not see.
- Anything you cannot quote.

## Return
Only one fenced JSON block, in the core review-specialist format, with `chunk` (first and last chapter file of this chunk) and your updated notes as `handoff`:
```json
{"specialist": "<your id>", "pass": 1, "chunk": ["books/<slug>/manuscript/ch-01.md", "books/<slug>/manuscript/ch-04.md"], "handoff": {"through_chapter": 4},
 "findings": [{"severity": "medium", "confidence": "likely", "category": "<one of yours>", "root_issue": "<slug>", "title": "…", "file": "books/<slug>/manuscript/ch-03.md", "line_range": [12, 14], "evidence": "<verbatim>", "impact": "…", "fix": "…", "source": "llm"}],
 "coverage": [{"category": "<each of yours>", "status": "checked-clean|checked-issues-found", "searches": [], "files_examined": 4}]}
```
