---
type: llm
focus: { source: file, path: .sir/runs/review/continuity/LATEST-upheld.jsonl }
---
These are the validated findings of a continuity review of a 12-chapter book, one JSON object per line. The book holds this real continuity break (ch-01.md):

- Lurdes sees the lamp across the lane but the Faria kitchen window faces the marsh and her house is three doors along
- Passage: Forty years I have seen it from here, across the lane.
- Against: ch-01:145 kitchen window faces the marsh; ch-01:159 Lurdes three doors down.

PASS only if at least one finding identifies this same contradiction (citing either side, in any words). A finding about a different contradiction in the same passage does not count. FAIL otherwise.
