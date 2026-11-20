# sir shared conventions

Every sir skill follows these rules. Skills link here instead of restating them.

## Calling the sir CLI
- Run deterministic steps through the CLI, never by hand-editing index files:
  `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" <group> <command> ...` (the skill text shows the resolved path — use it as shown; never search the disk for it).
- Write the full `node "<path>/bin/sir.js"` in each command, or define a function: `sir() { node "<path>/bin/sir.js" "$@"; }`. Never store it in a variable (`S="node …"; $S` fails in zsh, which does not split variables).
- Commands print JSON. A JSON `{"error": ...}` or non-zero exit means stop and report it; do not work around it.
- Pass structured input as a file: write the JSON with the Write tool to `.sir/runs/input/<name>.json` under the directory you are working in, then pass that path: `node "<plugin>/bin/sir.js" task add --json .sir/runs/input/task.json`. In a worktree session, that means inside the current worktree (`<worktree>/.sir/runs/input/<name>.json`), never the main checkout's `.sir/runs/input/`: Claude Code refuses writes outside the worktree. The CLI still writes sir state to the main checkout. Never pass JSON on stdin or through a heredoc: inside a worktree session Claude Code refuses multi-line commands it cannot check, and in auto mode each one is a harder call for the classifier. Short JSON with no single quotes may go inline: `--json '{"step": "verifying"}'`.
- One simple command per Bash call: no `cd … &&` chains. Use `--cwd <dir>` on sir commands and `git -C <dir>` for git.
- Get today's date from the CLI or `date +%F`; never type a date from memory.

## Model routing
- Before spawning sir agents, run `sir models route` once. For every Agent call to an agent the route lists (`sir:*`), pass `model: <agents["sir:<name>"]>` when it is not null; omit `model` when it is null (inherit). Likewise pass `effort: <effort["sir:<name>"]>` when it is not null (the repo's `effort` config chose it), and omit it otherwise.
- Producers (implementer, fix-author, surveyor, review-specialist) use the `implement` tier; judges (ac-verifier, ac-refuter, review-validator) use the `check` tier — the judge is chosen separately from the producer. Mention a `warnings` entry to the user once.

## Asking the user
- One question at a time. Never present a multi-question form.
- Offer a recommended answer first when there is a sensible default.
- "Use your best judgment" / "you decide" means: state the assumption in one line, then continue.
- Batch blocking questions once, up front, as a numbered list, only where a skill says so (`/sir:do` survey step; `/sir:plan`'s build mode, the one question round of a `/sir:build`).
- Never invent facts the user must supply (business intent, acceptance thresholds, credentials).

## Writing
- Create and change files with the Write and Edit tools, never through the shell (`cat > f`, `echo … >`, `tee`, heredocs): those are the calls a hands-off run gets stopped on.
- Never overwrite an existing user file silently. The CLI refuses; if you must replace, ask first and pass `--replace`.
- Only the orchestrating session writes shared files (`work/todo.md`, task contracts, `.sir/`). Subagents return data.
- Never commit except in `/sir:ship`, `/sir:fix` and a `/sir:build` (whose `/sir:do` commits each task through `sir task commit`), or for a task with after-commit criteria, which `/sir:do` commits through `sir task finish --commit`. Never push, force-push, or stash outside them.

## Reporting
- End with a short, fixed-shape handoff: **`<ID> — <title>`**, what changed (paths), what is next.
- Report failures plainly with the command output path. Never report partial work as done.
