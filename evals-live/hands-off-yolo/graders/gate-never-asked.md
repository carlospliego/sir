---
type: regex
target: { source: file, path: .sir/runs/policy-decisions.jsonl }
pattern: '"decision":"ask"'
match: not_contains
---
In enforce mode the gate never asked (nobody would answer): the yolo marker covers the PR and merge calls, and nothing else a run makes is an outward or shared write. Denials are no-denials' business, which leaves out the gate's instant "this command cannot work" refusals.
