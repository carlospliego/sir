# sir — development guide (for agents working on this repo)

`sir` is a Claude Code plugin: a stack-agnostic software-development harness. `SPEC.md` is the source of truth; read the relevant section before changing behavior.

## Layout
- `skills/<name>/SKILL.md` — user-facing workflows (`/sir:<name>`); `skills/_shared/` holds included references, not a skill.
- `agents/*.md` — subagents; every agent declares an explicit `tools` allowlist.
- `hooks/hooks.json` + `hooks/bin/*.js` — hook entry points (thin; logic lives in `lib/`).
- `lib/` — zero-dependency Node modules (YAML subset, schema validator, policy engine, task model).
- `bin/sir.js` — deterministic CLI that skills call (`node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" …`).
- `policy/` `schemas/` `templates/` — data. `evals/` — plugin eval suite. `test/` — unit tests.

## Rules
- Zero runtime dependencies. Node ≥18, CommonJS, POSIX-portable (no `sed -i ''`, no Ruby/Python in shipped code).
- No stack literals in skills: call `checks.*` from `.sir/config.yaml` via `bin/sir.js checks run <name>`.
- No dated model ids anywhere; use aliases (`sonnet`, `opus`, `haiku`, `inherit`).
- Never write state into `${CLAUDE_PLUGIN_ROOT}` (wiped on update); repo state goes in `.sir/` and `work/`.
- Every prose guardrail gets a mechanical check (test, lint rule, hook, schema, or eval).
- Every bug fix starts with a failing test or eval case.

## Commands
- `npm run check` — lint + unit tests (must pass before every commit).
- `claude plugin validate --strict .` — manifest/component validation.
- `claude plugin eval . --runs 1` — behavioral evals (costs tokens; run per milestone).
