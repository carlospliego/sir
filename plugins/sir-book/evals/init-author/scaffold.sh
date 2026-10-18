#!/usr/bin/env bash
# An empty book repo: just a README and one commit.
set -euo pipefail
printf '# The Salt Road\n\nA novel.\n' > README.md
git init -q -b main
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m init
