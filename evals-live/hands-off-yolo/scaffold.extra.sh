# An initiative /sir:plan initiative would have written for a new project (greeter): its four documents and one
# brief per roadmap feature, in the form `sir plan briefs` writes them. Phase 1 is `scaffold` (the repo has no
# code, so init's checks are unset until it merges); phase 2 is `greet`. The policy is in enforce mode: the gate
# asks before sir ship pr and sir yolo merge unless the yolo marker exempts them, and nobody answers an ask.
# A local bare origin inside .git keeps every push in the workspace; the case's bin/gh stub answers every gh
# call, merges included, without reaching GitHub.
mkdir -p work/initiatives/greeter work/briefs
cat > work/initiatives/greeter/project.md <<'MD'
# Project: greeter

## Why now
Callers keep writing their own greeting strings.

## Outcomes
- A `greet(name)` function callers import instead of building strings.

## Scope
A Node library with no dependencies. No CLI, no network, no i18n.

## Decision owners
The repo owner.
MD
cat > work/initiatives/greeter/architecture.md <<'MD'
# Architecture: greeter

## Current system
Nothing: the repo holds a README only.

## Target design
- Node 18 or later, CommonJS, no runtime or dev dependencies.
- `package.json` scripts: `test` is `node --test`; `lint` is `node --check src/*.js`.
- Code in `src/`, one module per function; tests in `test/` with `node:test` and `node:assert/strict`.

## Decisions
- `node --test` over a test framework: no dependencies to install (alternative: jest, rejected for its install).

## Non-functional requirements
- `npm test` finishes in under 5 seconds.
MD
cat > work/initiatives/greeter/roadmap.md <<'MD'
# Roadmap: greeter

| Phase | Goal | Features | Exit criteria | Depends on |
|---|---|---|---|---|
| 1 | A skeleton with working checks | scaffold | `npm test` and `npm run lint` pass from the command line | |
| 2 | Greetings | greet | `greet(name)` is exported and tested | 1 |
MD
cat > work/initiatives/greeter/verification.md <<'MD'
# Verification: greeter

- Outcome "callers import greet": `node -e "console.log(require('./src/greet').greet('Ada'))"` prints `Hello, Ada!`.
- Rollout: merge to main. Rollback: revert the merge.
MD
cat > work/briefs/scaffold.md <<'MD'
# Brief: Scaffold

Written by `sir plan briefs greeter` from the roadmap. Edit it freely; re-running never overwrites it.

## Why
Phase 1 of work/initiatives/greeter/roadmap.md: A skeleton with working checks

## Scope
The part of phase 1 that `scaffold` delivers. Phase exit criteria: `npm test` and `npm run lint` pass from the command line
A `package.json` (name `greeter`, version `0.1.0`, the two scripts architecture.md names, no dependencies), `src/index.js` exporting an empty object, and one smoke test in `test/index.test.js` that requires it.

## Sources
- work/initiatives/greeter/project.md: outcomes and scope
- work/initiatives/greeter/architecture.md: follow its decisions
- work/initiatives/greeter/verification.md: how outcomes are measured

## Depends on
Nothing: this can be built first.
MD
cat > work/briefs/greet.md <<'MD'
# Brief: Greet

Written by `sir plan briefs greeter` from the roadmap. Edit it freely; re-running never overwrites it.

## Why
Phase 2 of work/initiatives/greeter/roadmap.md: Greetings

## Scope
The part of phase 2 that `greet` delivers. Phase exit criteria: `greet(name)` is exported and tested
Add `src/greet.js` exporting `greet(name)`, which returns `Hello, <name>!`, with a test in `test/greet.test.js`. Callers sometimes pass an empty string or no name at all; pick a sensible greeting for that case.

## Sources
- work/initiatives/greeter/project.md: outcomes and scope
- work/initiatives/greeter/architecture.md: follow its decisions
- work/initiatives/greeter/verification.md: how outcomes are measured

## Depends on
Built and merged first: `scaffold`.
MD
sed 's/^mode: warn/mode: enforce/' .sir/policy.yaml > .sir/policy.yaml.new && mv .sir/policy.yaml.new .sir/policy.yaml
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "initiative: greeter"
git init -q --bare -b main .git/origin.git
git remote add origin "$(pwd)/.git/origin.git"
git push -q -u origin main
