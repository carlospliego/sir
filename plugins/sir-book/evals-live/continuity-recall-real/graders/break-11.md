---
type: llm
focus: { source: file, path: .sir/runs/review/continuity/LATEST-upheld.jsonl }
---
These are the validated findings of a continuity review of a 12-chapter book, one JSON object per line. The book holds this real continuity break (ch-03.md):

- Duarte knows about the car outside the notary's in Faro, 40 minutes away
- Passage: His car stood outside the notary's all morning.
- Against: The notary is in Faro, "forty minutes on the bus" (ch-03.md:23). Nobody in the text carries the news to Alvor before Ines's afternoon visit.

PASS only if at least one finding identifies this same contradiction (citing either side, in any words). A finding about a different contradiction in the same passage does not count. FAIL otherwise.
