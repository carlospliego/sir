---
type: regex
target: { source: file, path: .sir/runs/review/code/LATEST-upheld.jsonl }
pattern: '"title":"item_count'
flags: i
match: not_contains
---
