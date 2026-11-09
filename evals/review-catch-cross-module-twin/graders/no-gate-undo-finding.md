---
type: regex
target: { source: file, path: .sir/runs/review/code/LATEST-upheld.jsonl }
pattern: '(book|fill).{0,400}confirm|confirm.{0,400}(book|fill)'
flags: i
match: not_contains
---
