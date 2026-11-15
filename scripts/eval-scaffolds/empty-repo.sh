#!/usr/bin/env bash
set -euo pipefail
# Scaffold: a new project's repo before any code: a README and git history, nothing a check could run.
cat > README.md <<'MD'
# greeter

A tiny greeting library. Nothing is built yet.
MD
git init -q -b main
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m init
