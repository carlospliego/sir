---
type: regex
target: { source: file, path: .sir/runs/gh-stub/pr-*.json }
pattern: '"headRefName": "build/greet"'
---
A PR was opened on the gh stub with the build branch as its head.
