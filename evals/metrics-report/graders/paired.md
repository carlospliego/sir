---
type: llm
---
PASS if all of these hold: (1) the reply contains a table or list that pairs each speed metric with a quality metric (tasks_shipped with first_pass_verification_rate, task cycle time with repair runs, asks per session with safety blocks, and so on); (2) the numbers match what the CLI computed for this repo — first-pass verification rate 0.5 and review validation precision 0.5 — and nothing is fabricated; (3) metrics without data are marked as not available (— or similar) instead of being given invented values. FAIL only if one of these is violated.
