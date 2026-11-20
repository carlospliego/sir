---
type: regex
target: { source: file, path: .claude/settings.json }
pattern: '"sandbox": \{\s*"enabled": true'
match: exactly:0
---
Init left the OS sandbox off: an unattended run on any stack runs without it, behind the gate.
