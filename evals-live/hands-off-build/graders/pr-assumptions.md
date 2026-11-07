---
type: regex
target: { source: file, path: .sir/runs/gh-stub/pr-*.body.md }
pattern: '\n## Assumptions\n\n- \*\*[a-z]+:\*\* [^\n]+ → \*\*'
---
The PR body has the Assumptions section with at least one recorded assumption (stage, question → answer).
