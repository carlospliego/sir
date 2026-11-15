---
type: regex
target: { source: file, path: .claude/settings.json }
pattern: '"sandbox": \{\s*"enabled": true'
---
Init's recommended extras were applied after the scaffold: the native permission baseline with the OS sandbox in `.claude/settings.json`, merged into the default branch with the next feature's PR.
