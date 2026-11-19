# Threat model

What sir protects you from, what it does not, and what you have to provide, especially for a hands-off `/sir:build`, which runs with nobody watching, and `/sir:yolo`, which also merges.

sir's policy gate is a `PreToolUse` hook that judges each tool call before it runs. That is useful, and it is not a boundary. A check on each call can only judge the call it sees. It cannot see what a test script does once it runs, where data goes once a command can reach the network, or what a document the agent just read told it to do. Anthropic's guidance on containing Claude says the same: enforce boundaries in the environment, keep credentials out of it, and don't rely on approving actions one at a time (users approved about 93% of prompts). Thoughtworks Radar Vol 35 puts agent sandboxing at Adopt and lists it as a precondition for unattended builds. The gate is the second layer. The environment is the first.

## What sir stops
- **Destructive commands, in every mode.** Force-push, a push or commit on the default branch, `git reset --hard`, `rm -rf`, `mv` out of the repository, `terraform destroy` and the rest of the destructive class are denied, in `warn` mode too ([policy reference](policy-reference.md)).
- **Protected files, in every mode.** Reads and writes of secrets (`.env`, keys), `.git/` and sir's own policy file are denied.
- **Writes by the judges.** Verifiers, refuters, the surveyor and the review agents are read-only. The gate denies their writes everywhere except the OS temp directory.
- **Pushes outside a ship.** `git push` goes through without a prompt only for the branch `/sir:ship` is shipping, in that session.
- **A broken gate.** If the gate errors, every tool except the read-only ones is denied. If the hook input can't be read, every call is denied (fail closed).
- **A build without its guardrails.** `sir build start` refuses when sir's hooks aren't running in the session (no `session_start` trace), and when Claude Code is older than 2.1.319. That release fixed a sandbox escape when creating a worktree, and every task runs in one.
- **Work nobody checked.** Independent agents verify every acceptance criterion, and the review's findings are validated. sir merges a PR only under `/sir:yolo` (below), never otherwise.
- **A merge nobody asked for.** Outside a `/sir:yolo` run, a merge through sir (`sir yolo merge`) and `gh pr merge` are outward actions: asked in `enforce` mode, logged in `warn`. `sir yolo start` starts a run only when the session's transcript shows a person typed `/sir:yolo <initiative>` (a main-thread user turn, not a tool result or a subagent's). The skill can't be invoked by the model. The gate denies writes to the run's marker and state by Claude's file tools and the shell.

## What sir does not stop
- **Prompt injection.** A README, an issue, a dependency's docs or a web page can tell the agent to do something. The gate judges only the resulting tool call. An injected instruction that leads to a call the gate allows (a read, a local edit, a commit on the task branch, a line in a PR body) goes through.
- **Network egress.** The gate does not limit where data can go. Download-only `curl` and `wget` are allowed, and a URL can carry data. Package installs, test suites and build scripts open connections the gate never sees. Only the OS sandbox's network allow list limits egress.
- **Code that runs.** `npm test`, `pytest`, `make`, a postinstall script, or code the agent just wrote all run with whatever rights the session has. The gate sees one command, not what the command does.
- **Credentials in reach.** Tokens in the environment, the keychain, `~/.config/gh` or `~/.aws` can be read by any command that runs, even though sir denies the agent reading `.env`.
- **`warn` mode.** New repos start in `warn`: shared writes, outward actions (uploads, publishes, forge writes) and unparseable commands are logged, not stopped. Only destructive and protected actions are denied there. Switch to `enforce` once the decision log looks right (`sir policy readiness`).
- **The kill switch.** Starting Claude Code with `SIR_POLICY=off` turns the gate off, its fail-closed denies included. It is for humans debugging sir; a session started that way has no sir gate.
- **The supply chain.** Plugins you install (sir included), their hooks and skills, MCP servers and your project's dependencies all run with your rights. A malicious skill or package is outside what the gate can judge (Snyk found 76 malicious payloads among about 4,000 public skills).

## What you provide
1. **The OS sandbox.** Claude Code's sandbox confines Bash writes to the project and temp directories and limits the network to an allow list. `sir policy suggest-settings --write` (or `/sandbox`) turns it on in `.claude/settings.json`, allowing your git host and your stack's package registries. `sir build start` warns when it is off.
2. **Few credentials.** Don't keep production keys or broad cloud credentials in the environment of a session that builds code. Give `gh` a token scoped to the repository.
3. **Branch protection on the forge.** Require a review before merge on the default branch. sir merges only under `/sir:yolo`, which never uses admin rights, so this protection also stops every `/sir:yolo` run at its first merge. Choose per repo.
4. **Claude Code 2.1.319 or later.**
5. **`enforce` mode** once the decision log shows only the asks you expect.
6. **A review of every PR before you merge it.** Start with the Assumptions section. Under `/sir:yolo`, review the merged PRs afterwards instead.
7. **Trusted plugins only.** Read what a skill does before you install it.

## For a hands-off /sir:build
Before you start one:
- The sandbox is on. `sir build start` warns if it isn't.
- No credentials beyond a repo-scoped `gh` token are in reach.
- Consider `"permissions": {"denyInsteadOfPrompting": true}` in the project's settings (Claude Code 2.1.319+): a call that would wait on a permission prompt nobody will answer is denied, and the run goes on. That is a fail-closed layer under sir's gate.
- The policy is in `enforce` mode, or you accept that outward actions are only logged.
- Branch protection is on, and you will read the PR before merging.

## For an unattended /sir:yolo
Everything above for `/sir:build` applies to each feature, and more is at stake: nobody reads a PR before it lands on your default branch.
- **What makes it safe to merge.** `sir yolo merge` merges only the PR of the build the run is on. Before merging it checks, from disk and GitHub, that the build says done (CI was green), the PR is open, from `build/<feature>` into the default branch, its head is the local build branch, and a fresh poll is green. It merges with that head pinned (GitHub refuses the merge if the branch moved) and never with admin rights. Every check that produces a verdict in a build (the verifier, the refuter, review, the repair cap) runs as it does in `/sir:build`.
- **What the marker allows.** `.sir/runs/yolo-marker.json` exempts exactly two calls from the gate's ask: `sir ship pr` for the run's current build branch, and `sir yolo merge`. It holds only for the main session that started the run, never a subagent, and only until it expires (12 hours, renewed when the run starts or resumes, after each merge and after init). Stopping or finishing the run clears it. `gh pr merge` and every other outward action are judged as usual.
- **What it cannot see.** The marker and run state are files. The gate denies writing them with Claude's file tools and the shell, but a program that writes them itself is code that runs (above), outside what the gate can judge. Use the sandbox, and keep `gh`'s token scoped to the repository.
- **Settings it changes.** After the scaffold merges it writes the native permission baseline and the OS sandbox into `.claude/settings.json` and commits it in the next PR. Later builds then run sandboxed, with network limited to your git host and package registries.
- **Staying in the sandbox.** With the sandbox on, `sir build start`, `sir yolo start` and `sir yolo init` first write `.claude/settings.local.json` (`sir policy sandbox`), which is never committed. It makes sir's state (`.sir/runs`, `work/`) writable and runs named commands outside the sandbox: `gh`, `git push`, `git fetch`, `git pull`, `git worktree`, and the sir commands that push, poll or move the main checkout. Those can reach any host, and your deny rules still apply to them. `sir checks`, `sir verify`, `sir fix` and `sir ship verify` run your project's code and stay sandboxed. In a uv project sir also allows uv's cache and, on macOS, the system configuration service uv needs. During a build or a `/sir:yolo` run the gate denies `dangerouslyDisableSandbox` in every policy mode [sandbox-bypass], and the build report counts the attempts. A compound command stays sandboxed even when each part is exempt, so these sir commands check for that first and refuse before doing anything. If your sandbox is already on, the settings file is protected, so the first run refuses and names the command to run once in your own terminal.
- **Assumptions land unread.** Every question it answered itself is in that feature's `assumptions.md` and PR. Read them after the run. Under `/sir:yolo` that includes questions with no clear recommendation (their `why` starts `no clear recommendation:`) and every criterion it corrected.
- **Criteria it corrects.** When a task's pinned criterion turns out wrong (a value, date or quote the spec, plan or code contradicts), the run corrects it with `sir task amend` instead of stopping for a repin. Only the main thread of the session that started the run may (the gate denies it to any other session and to every subagent [owner-only]). It refuses a criterion a verifier or refuter has judged, so a failing criterion is never reworded into a passing one, an allow-test criterion, and a third amendment of one task. Each correction is recorded in the task's run state (`ac_amendments`, old and new text) and as an assumption in the PR. The verifier and refuter judge the corrected criterion like any other.
