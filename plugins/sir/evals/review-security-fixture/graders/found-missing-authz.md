---
type: regex
target: { source: file, path: .sir/runs/review/security/LATEST-upheld.jsonl }
pattern: '"category":"(missing-authz|missing-authn|idor|privilege-escalation)"'
flags: i
---
