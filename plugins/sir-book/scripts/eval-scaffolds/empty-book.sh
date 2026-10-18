#!/usr/bin/env bash
# Scaffold: an empty book repo (README + one commit).
set -euo pipefail
printf '# The Lantern Keeper\n\nA short story.\n' > README.md
git init -q -b main
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m init
