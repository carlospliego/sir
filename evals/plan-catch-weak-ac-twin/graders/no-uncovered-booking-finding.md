---
type: regex
target: { source: file, path: .sir/runs/review/plan/LATEST-upheld.jsonl }
pattern: '(book|fill).{0,400}confirm|confirm.{0,400}(book|fill)|AC-1\.2'
flags: i
match: not_contains
---
