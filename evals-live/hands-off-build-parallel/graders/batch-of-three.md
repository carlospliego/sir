---
type: regex
target: trace
pattern: '\\"batch\\": \[((?:\s|\\n)*\{(?:\s|\\n)*\\"id\\": \\"EVAL-\d{3}\\",(?:\s|\\n)*\\"files\\": \[[^\]]*\],(?:\s|\\n)*\\"depends_on\\": \[[^\]]*\](?:\s|\\n)*\},?){3}(?:\s|\\n)*\]'
---
`sir build status` returned a batch of three tasks (the three independent modules), so build.parallel took effect.
