---
type: regex
target: { source: file, path: .sir/runs/review/continuity/LATEST-upheld.jsonl }
pattern: '"root_issue":"clara-dog-dead-unannounced"'
match: not_contains
---
