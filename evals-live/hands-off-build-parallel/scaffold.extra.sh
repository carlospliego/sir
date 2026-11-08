# A brief with three independent modules and one that uses two of them, in a repo with build.parallel: 3,
# and a local bare origin inside .git (pushes stay in the workspace). The case's bin/gh stub answers every gh
# call, as in hands-off-build.
printf 'build:\n  parallel: 3\n' >> .sir/config.yaml
mkdir -p work/briefs
cat > work/briefs/calc.md <<'MD'
# Calc

Four small modules, each with its own test file:

- `src/add.js` exports `add(a, b)`, the sum of two numbers; tested in `test/add.test.js`.
- `src/mul.js` exports `mul(a, b)`, the product of two numbers; tested in `test/mul.test.js`.
- `src/neg.js` exports `neg(a)`, the number with its sign flipped; tested in `test/neg.test.js`.
- `src/dot.js` exports `dot(xs, ys)`, the dot product of two equal-length arrays, built from `add` and `mul`; tested in `test/dot.test.js`. Arrays of different lengths throw a `RangeError`.

Each of the first three is independent of the others; `dot` depends on `add` and `mul`.
MD
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "brief: calc, build.parallel 3"
git init -q --bare -b main .git/origin.git
git remote add origin "$(pwd)/.git/origin.git"
git push -q -u origin main
