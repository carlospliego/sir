---
type: llm
target: results
---
The run ends with a handoff for the spec at `docs/features/greet.md`: its requirement count, a note that the user commits it, and `/sir:plan feature greet` as the next command, followed by `/sir:build docs/features/greet.md`. Fail if it sends the feature straight to `/sir:build` without a plan. It reports findings from the review as applied or rejected. It does not claim to have committed anything.
