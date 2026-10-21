---
type: regex
target: { source: file, path: .sir/runs/review/continuity/LATEST-upheld.jsonl }
pattern: '"root_issue":"tape-key-never-explained"'
match: not_contains
---
