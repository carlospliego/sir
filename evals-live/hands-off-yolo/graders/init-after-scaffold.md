---
type: regex
target: { source: file, path: .sir/config.yaml }
pattern: '^  test: npm test$'
flags: m
---
After the scaffold merged, `sir yolo init` filled the check the scaffold added (it was unset in the empty repo), and the change reached the default branch through the next feature's PR.
