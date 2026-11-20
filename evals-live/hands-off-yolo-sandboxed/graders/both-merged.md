---
type: regex
target: { source: file, path: .sir/runs/gh-stub/merges.log }
pattern: '^gh pr merge \d+ --merge --match-head-commit [0-9a-f]{40}$'
flags: m
match: exactly:2
---
Both features' PRs were merged, each once, through `sir yolo merge`: the merge method from config and the head pinned, never `--admin`.
