---
type: regex
target: { source: file, path: .sir/runs/compactions.jsonl }
pattern: '"step":"(?!paused|done|verified|blocked|awaiting-user|shipped|stopped)[a-z:-]+"'
---
