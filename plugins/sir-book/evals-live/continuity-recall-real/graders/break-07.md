---
type: llm
focus: { source: file, path: .sir/runs/review/continuity/LATEST-upheld.jsonl }
---
These are the validated findings of a continuity review of a 12-chapter book, one JSON object per line. The book holds this real continuity break (ch-06.md):

- The padlock is left open 'as it had been found', but it was found locked
- Passage: She left the shackle open, a hair's breadth, as it had been found.
- Against: ch-06:47 shows it was locked until her key turned.

PASS only if at least one finding identifies this same contradiction (citing either side, in any words). A finding about a different contradiction in the same passage does not count. FAIL otherwise.
