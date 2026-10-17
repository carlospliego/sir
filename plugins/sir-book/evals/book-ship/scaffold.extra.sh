# The finished draft sits on the kit's draft branch; the final gate passed; the book is compiled.
mkdir -p .sir/runs/book
printf '{"step": "final-passed", "chapter": 3, "gates": {"CH-001": "passed", "CH-002": "passed", "CH-003": "passed", "final": "passed"}}\n' > .sir/runs/book/loop.json
git checkout -q -b book/draft
node .sir/kits/book/bin/book.js compile > /dev/null
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -qm "checkpoint(CH-003): compiled manuscript"
# The test remote lives inside .git so the scaffold never writes outside its workspace.
git init -q --bare -b main .git/sir-test-origin.git
git remote add origin "$(pwd)/.git/sir-test-origin.git"
git push -q origin main
