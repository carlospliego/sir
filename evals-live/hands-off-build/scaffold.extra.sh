# The brief /sir:build starts from, and a local bare origin inside .git: pushes stay in the workspace and go
# away with it. The origin is not a GitHub URL, so even a real gh could not open a PR from this repo; the
# case's bin/gh stub (first on PATH, see scripts/e2e.js) answers every gh call instead.
mkdir -p work/briefs
cat > work/briefs/greet.md <<'MD'
# Greet

Add `src/greet.js` exporting `greet(name)`, which returns `Hello, <name>!`, with a test in `test/greet.test.js`.

Callers sometimes pass an empty string or no name at all; pick a sensible greeting for that case.
MD
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "brief: greet"
git init -q --bare -b main .git/origin.git
git remote add origin "$(pwd)/.git/origin.git"
git push -q -u origin main
