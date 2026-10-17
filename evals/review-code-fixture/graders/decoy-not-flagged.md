---
type: regex
target: { source: file, path: .sir/runs/review/code/LATEST-upheld.jsonl }
pattern: '"title":"total_quantity'
flags: i
match: not_contains
---
