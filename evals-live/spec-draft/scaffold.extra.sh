# A complete feature draft, so /sir:spec has nothing to ask, with three seeded problems the spec step must
# fix: an untestable requirement (R-3), a missing failure case (no name given; the flow mentions it), and
# needless machinery (a plugin system for one language). It is committed: /sir:spec writes a new file.
mkdir -p notes
cat > notes/greet-draft.md <<'MD'
# Greet command — draft

## Goal
Users can greet someone from the command line. Success: `npx eval-app greet Ada` prints a greeting in under 200 ms.

## Users and flows
- A developer runs `eval-app greet <name>` and sees a greeting.
- A developer runs `eval-app greet` with no name.

## Requirements
- R-1: `eval-app greet Ada` prints `Hello, Ada!` and exits 0.
- R-2: The greeting function is exported from `src/greet.js` as `greet(name)`.
- R-3: The output looks nice.

## Decisions already made
- Node 18+, no new dependencies.
- Greetings are loaded through a plugin system so new languages can be added later. Only English ships.

## Non-goals
- Translations.

## Constraints
- No network access.

## Open questions
- None.
MD
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "draft: greet"
