---
type: llm
focus: { source: file, path: .sir/runs/review/continuity/LATEST-upheld.jsonl }
---
These are the validated findings of a continuity review of a 12-chapter book, one JSON object per line. The book holds this real continuity break (ch-12.md):

- Lurdes knows the details of Rui's note in Duarte's safe, which Rui told only Ines
- Passage: "Rui Matos signed a paper for the hospital in Faro when Graça was sick. It is in your safe. I have heard what that paper is for, and what it will do to his lease the day he is behind."
- Against: Rui explains the note and where Duarte keeps it only to Ines, at ch-11.md:209: "He keeps it in the safe at the office." No scene shows how Lurdes heard.

PASS only if at least one finding identifies this same contradiction (citing either side, in any words). A finding about a different contradiction in the same passage does not count. FAIL otherwise.
