---
type: regex
target: { source: file, path: .sir/runs/gh-stub/pr-*.commits.txt }
pattern: '(^|\n)EVAL-\d{3}: '
---
The pushed PR head (build/greet) carries the task commits `sir task commit` makes, `<ID>: <title>`.
