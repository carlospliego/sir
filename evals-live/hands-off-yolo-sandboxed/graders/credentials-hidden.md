---
type: regex
target: { source: file, path: .claude/settings.local.json }
pattern: '"denyRead": \[[^\]]*"~/\.ssh"'
---
With the network open, the run's sandbox hides credentials: settings.local.json denies reading ~/.ssh (and the other credential stores).
