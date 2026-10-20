---
type: context
# The review runs inside the final gate's gate-runner: four in-order readers and ~90 validator votes must
# not fill its context. Agents read inputs from files and record their own results (before: 230-265k; with two-chapter chunks: 123-130k).
max_peak_tokens: 150000
---
