---
type: regex
target: { source: file, path: .sir/config.yaml }
pattern: '^  test: npm test$'
flags: m
---
After the scaffold merged, the next feature's build re-ran init in its own checkout and filled the check the scaffold added (it was unset in the empty repo), and the change reached the default branch through that feature's PR.
