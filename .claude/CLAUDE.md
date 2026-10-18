# sir marketplace — development guide (for agents working on this repo)

This repo is a Claude Code **marketplace** (`.claude-plugin/marketplace.json`) holding several plugins under `plugins/`. `SPEC.md` (v1), `SPEC-v2.md` and `SPEC-v3.md` are the source of truth; read the relevant section before changing behavior.

## Plugins
- `plugins/sir/` — the core harness: domain-neutral engine (contracts, verification, review engine, policy gate, state spine, traces, metrics, ship) plus the bundled software kit in `kits/software/`.
- `plugins/sir-book/` — the book kit: writes a fiction book from the author's spec with chapter, act and final gates. Depends on `sir`.

## Layout (per plugin)
- `skills/<name>/SKILL.md` — user-facing workflows (`/<plugin>:<name>`); `skills/_shared/` holds included references, not a skill.
- `agents/*.md` — subagents; every agent declares an explicit `tools` allowlist.
- `hooks/` — only the core registers hooks; kits contribute data the core hooks read.
- `lib/` — zero-dependency Node modules. `bin/` — deterministic CLIs that skills call.
- `evals/` — plugin eval suite. `test/` — unit tests.

## Rules
- Zero runtime dependencies. Node ≥18, CommonJS, POSIX-portable (no `sed -i ''`, no Ruby/Python in shipped code).
- Plugins never read each other's files at runtime (`${CLAUDE_PLUGIN_ROOT}` is per plugin). Kits meet the core in the user's repo: kit data is vendored into `.sir/kits/<id>/`.
- The core holds no domain literals outside `kits/`: no stack or book vocabulary in core skills, agents or `lib/`.
- No stack literals in skills: call `checks.*` from `.sir/config.yaml` via `bin/sir.js checks run <name>`.
- No dated model ids anywhere; use aliases (`sonnet`, `opus`, `haiku`, `inherit`).
- Never write state into `${CLAUDE_PLUGIN_ROOT}` (wiped on update); repo state goes in `.sir/` and `work/`.
- Every prose guardrail gets a mechanical check (test, lint rule, hook, schema, or eval).
- Every bug fix starts with a failing test or eval case.

## Commands (repo root)
- `npm run lint && npm test` — marketplace lint + every plugin's lint and unit tests (must pass before every commit).
- `npm run validate` — `claude plugin validate --strict` for the marketplace and each plugin.
- Per plugin (`cd plugins/<name>`): `npm run check`, `npm run e2e` (live headless sessions; costs tokens).
