---
type: regex
target: { source: file, path: .claude/settings.local.json }
pattern: '"allowWrite": \[[^\]]*\.sir/runs'
---
Before turning the sandbox on, init wrote the settings the run needs to stay inside it: sir's state in the main checkout is writable.
