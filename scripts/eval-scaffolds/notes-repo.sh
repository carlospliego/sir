#!/usr/bin/env bash
# Scaffold: a team handbook repo — no code at all — with a tiny non-software kit ("notes")
# vendored in .sir/kits/notes/. Proves the core runs on kit data alone.
set -euo pipefail
cat > README.md <<'MD'
# Team handbook

Pages for new joiners live in `docs/`.
MD
mkdir -p docs .sir/kits/notes/bin
cat > docs/index.md <<'MD'
# Handbook index

- (pages are added here)
MD
cat > .sir/kits/notes/kit.yaml <<'YAML'
# A minimal non-software kit: handbook pages judged by verbatim quotes, worked on a branch with
# a checkpoint commit per passed gate.
id: notes
title: Handbook notes
version: 1
prefix: DOC
producer:
  agent: null
  isolation: branch
  branch: notes/draft
vocabulary:
  anchors: [page, section, heading, names?, lists?, explains?, ends?]
checks:
  pages: "node .sir/kits/notes/bin/check.js"
verify:
  judge: quote
  trivial: null
gates:
  task:
    checks: [pages]
    verify: true
    review: null
    checkpoint: ["docs/**", "work/**"]
spine:
  commands: "Commands: /sir:task · /sir:do <ID> · /sir:verify <ID> · /sir:ship"
YAML
cat > .sir/kits/notes/bin/check.js <<'JS'
// Every page in docs/ starts with a "# " title and has no TODO markers.
const fs = require('fs');
const path = require('path');
let bad = 0;
for (const f of fs.readdirSync('docs').filter((x) => x.endsWith('.md'))) {
  const t = fs.readFileSync(path.join('docs', f), 'utf8');
  if (!/^# \S/.test(t)) { console.log(`error: docs/${f} has no "# " title on line 1`); bad++; }
  if (/\bTODO\b/.test(t)) { console.log(`error: docs/${f} contains TODO`); bad++; }
}
console.log(bad ? `${bad} problem(s)` : 'pages ok');
process.exitCode = bad ? 1 : 0;
JS
git init -q -b main
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m init
