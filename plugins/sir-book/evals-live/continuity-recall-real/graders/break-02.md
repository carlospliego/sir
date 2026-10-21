---
type: llm
focus: { source: file, path: .sir/runs/review/continuity/LATEST-upheld.jsonl }
---
These are the validated findings of a continuity review of a 12-chapter book, one JSON object per line. The book holds this real continuity break (ch-01.md):

- Lurdes's window gives onto the lane, yet she says she watches the marsh from it
- Passage: I have watched the marsh from my window since the flood
- Against: ch-01:109 says the window gave onto the lane.

PASS only if at least one finding identifies this same contradiction (citing either side, in any words). A finding about a different contradiction in the same passage does not count. FAIL otherwise.
