---
type: context
# A long book must not grow the main session per chapter (each gate runs in a subagent), and the
# main session must never come near the window, across 12 chapters and all their resumes.
marker: 'chapter-done'
min_marks: 12
max_growth_per_mark: 12000
max_peak_tokens: 180000
---
