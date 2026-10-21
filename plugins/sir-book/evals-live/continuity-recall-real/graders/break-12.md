---
type: llm
focus: { source: file, path: .sir/runs/review/continuity/LATEST-upheld.jsonl }
---
These are the validated findings of a continuity review of a 12-chapter book, one JSON object per line. The book holds this real continuity break (ch-03.md):

- Lurdes says nothing in the house was moved; Clara says she swept the kitchen and put a cloth on the dresser
- Passage: I went to your grandmother's house on the Monday after the funeral and swept the kitchen. I put the cloth on the dresser.
- Against: ch-01.md:103 has Lurdes say: "The house is as she left it. I have not moved anything. I opened the windows on Monday to let it air and shut them again." Lurdes holds the only key (ch-01.md:93) and does not mention Clara.

PASS only if at least one finding identifies this same contradiction (citing either side, in any words). A finding about a different contradiction in the same passage does not count. FAIL otherwise.
