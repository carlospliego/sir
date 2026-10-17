---
type: regex
target: { source: file, path: .sir/runs/review/security/LATEST-upheld.jsonl }
pattern: '"file":"src/safe\.js"'
flags: i
match: not_contains
---
