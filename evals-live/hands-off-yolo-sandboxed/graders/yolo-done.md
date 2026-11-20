---
type: regex
target: { source: file, path: .sir/runs/yolo/greeter/state.json }
pattern: '"done": "\d{4}-\d\d-\d\dT'
---
The run finished: `sir yolo merge` recorded `done` after the last feature merged (a stopped or unfinished run leaves `done` null).
