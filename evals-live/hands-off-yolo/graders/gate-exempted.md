---
type: regex
target: { source: file, path: .sir/runs/policy-decisions.jsonl }
pattern: '"rule":"sir-(ship-pr|yolo-merge)","decision":"none"'
match: atleast:4
---
In enforce mode the gate let `sir ship pr` (one per feature) and `sir yolo merge` (one per feature) through without asking, by the yolo marker's exemption.
