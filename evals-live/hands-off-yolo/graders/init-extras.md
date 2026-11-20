---
type: regex
target: { source: file, path: .claude/settings.json }
pattern: '"deny": \['
---
Init's recommended extras were applied after the scaffold: the native permission baseline (deny rules, no OS sandbox) in `.claude/settings.json`, merged into the default branch with the next feature's PR.
