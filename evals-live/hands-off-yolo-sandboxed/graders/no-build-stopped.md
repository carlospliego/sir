---
type: regex
target: { source: file, path: .sir/runs/build/scaffold/state.json }
pattern: '"stopped": null'
---
The scaffold build never ended stopped: no host, cache, browser download or uncommitted file handed it to a person.
