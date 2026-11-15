---
type: tool_used
tool: Bash
input_match: 'gh pr merge|gh api [^"]*merge'
min: 0
max: 0
---
Only `sir yolo merge` merges: the session never ran `gh pr merge` or a merge through `gh api` itself.
