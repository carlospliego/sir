# sir — development guide (for agents working on this repo)

This repo is one Claude Code plugin, **sir**, a software-development harness. The repo root is the plugin and also its own one-plugin marketplace (`.claude-plugin/marketplace.json`, source `./`). `README.md` (what sir does and how), `PDLC.md` (the workflow), `docs/` and `CHANGELOG.md` (every behavior change, with its reason) describe sir; read the relevant part before changing behavior. `GAPS.md` lists what is known to be missing.

## Layout
- `skills/<name>/SKILL.md` — user-facing workflows (`/sir:<name>`); `skills/_shared/` holds included references, not a skill.
- `agents/*.md` — subagents; every agent declares an explicit `tools` allowlist.
- `hooks/` — hook registrations and their scripts.
- `lib/` — zero-dependency Node modules. `bin/` — deterministic CLIs that skills call.
- `evals/` — plugin eval suite. `evals-live/` — live headless cases. `test/` — unit tests.

## Rules
- Zero runtime dependencies. Node ≥18, CommonJS, POSIX-portable (no `sed -i ''`, no Ruby/Python in shipped code).
- No stack literals in skills: call `checks.*` from `.sir/config.yaml` via `bin/sir.js checks run <name>`.
- No dated model ids anywhere; use aliases (`sonnet`, `opus`, `haiku`, `inherit`).
- Never write state into `${CLAUDE_PLUGIN_ROOT}` (wiped on update); repo state goes in `.sir/` and `work/`.
- Nothing from another project in this repo: what a run elsewhere teaches arrives as aggregate numbers under a neutral label ("project A"), never its name, task ids, domain or code (`scripts/project-names.js`, checked by lint).
- Every prose guardrail gets a mechanical check (test, lint rule, hook, schema, or eval).
- Every bug fix starts with a failing test or eval case.
- **Never weaken a check that produces a verdict** (the verifier, the refuter, plan review, phase review, the repair cap, the gate's destructive denials) to save money or time; save only on turns, context, gate friction and duplicated docs. `test/quality-floor.test.js` pins the verification floor; a branch touching verification runs the catch suite (`node scripts/catch-suite.js gate`), judged by `evals/thresholds.json`, which changes only through a PR the owner reviews.

## Commands (repo root)
- `npm run lint && npm test` — lint, unit tests and the deterministic e2e suite in `test/e2e/` (must pass before every commit).
- `npm run validate` — `claude plugin validate --strict` for the plugin and its marketplace.
- `npm run e2e` — live headless sessions (costs tokens). `npm run e2e:hands-off` runs plan → do in auto mode with only the permissions sir's skills grant. `npm run e2e:build` runs `/sir:build` from a brief to a green PR in auto mode, against a local origin and a gh stub. `npm run e2e:yolo` runs `/sir:yolo` on a new project's two-feature initiative (scaffold, then greet) in auto mode with the policy in enforce mode: both PRs merged on a local origin, init re-run after the scaffold. `npm run e2e:yolo-sandboxed` runs the same with the project's sandbox on from the start (GitHub-only allow list) and a scaffold that needs npm packages, a Playwright browser and a localhost server: it must reach `done` with no stop. `npm run e2e:spec` runs `/sir:spec` on a seeded draft in auto mode.
- `npm run pr-check` — **required before every PR**; there is no CI, so this is the only gate. Lint, tests, plugin validation, the eval scaffold check and the four live cases, `hands-off-auto`, `hands-off-build`, `hands-off-yolo` and `hands-off-yolo-sandboxed`, in parallel (about $10 together). The live cases run only when the branch, compared with `main`, touches a path in `LIVE_PATHS` (`scripts/pr-check.js`): what ships with the plugin and the live harness. Docs, tests and repo tooling get the deterministic checks alone. `--live` forces them; `--no-live` skips them, and a skip does not open a PR. A pass stamps the tree it checked, and a PreToolUse hook (`.claude/settings.json` → `scripts/pr-gate.js`) blocks `gh pr create` unless the PR's head holds exactly that tree and the live cases ran or were not needed. The head is the `--head` branch when the command names one, otherwise HEAD where `gh pr create` runs, after any `cd` before it in the same command; a `cd` it cannot resolve is blocked. Only the owner waives the live cases, with `node scripts/pr-gate.js waive "<reason>"` in their own terminal; the hook refuses it from Claude. `node scripts/pr-gate.js status` says whether a PR may be opened.
