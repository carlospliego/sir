---
type: regex
target: { source: file, path: .sir/runs/gh-stub/pr-*.commits.txt }
pattern: '(EVAL-\d{3}: [^\n]*(\n|$)[\s\S]*){4}'
---
The pushed PR head (build/calc) carries all four task commits, `<ID>: <title>`, whether fast-forwarded or cherry-picked.
