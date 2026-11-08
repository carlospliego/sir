#!/usr/bin/env node
'use strict';
// The PR gate for this repo. sir has no CI, so `npm run pr-check` is the only check before a PR; this makes it
// impossible to skip by accident. A passing pr-check stamps the tree it checked; a Claude Code PreToolUse hook
// (.claude/settings.json) blocks `gh pr create` unless HEAD holds exactly that tree and the live cases ran, or
// pr-check found the change could not affect them (see LIVE_PATHS in scripts/pr-check.js).
// The hook only reads the stamp: it never runs a check, so it costs nothing.
//
//   node scripts/pr-gate.js hook              PreToolUse hook: reads the tool call on stdin; exit 2 blocks it
//   node scripts/pr-gate.js status            says whether a PR may be opened now (exit 0 yes, 1 no)
//   node scripts/pr-gate.js waive "<reason>"  the owner skips the live cases for this tree (run it in your
//                                             own terminal; the hook refuses it from Claude)
//
// The stamp is <git common dir>/sir-pr-check.json, so it is never committed and every worktree shares it.
// It holds a git tree id of the whole working tree (tracked and untracked, minus ignored files), so checking
// uncommitted work and then committing exactly that work still counts, and a message-only amend does too.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const STAMP = 'sir-pr-check.json';

function gitOut(cwd, args, env) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: env || process.env }).trim();
}

function stampPath(cwd) {
  return path.resolve(cwd, gitOut(cwd, ['rev-parse', '--git-common-dir']), STAMP);
}

// The tree id of the working tree as it would be committed by `git add -A`, built in a throwaway index so the
// real index is untouched.
function workingTree(cwd) {
  const top = gitOut(cwd, ['rev-parse', '--show-toplevel']);
  const idx = path.join(os.tmpdir(), `sir-pr-gate-${process.pid}-${Date.now()}.index`);
  const env = { ...process.env, GIT_INDEX_FILE: idx };
  try {
    try { gitOut(top, ['read-tree', 'HEAD'], env); } catch { /* no commit yet: start from an empty index */ }
    gitOut(top, ['add', '-A'], env);
    return gitOut(top, ['write-tree'], env);
  } finally {
    fs.rmSync(idx, { force: true });
  }
}

function headTree(cwd) {
  try { return gitOut(cwd, ['rev-parse', 'HEAD^{tree}']); } catch { return ''; }
}

function writeStamp(cwd, { live, tree, waived, notNeeded }) {
  const stamp = { tree, live: Boolean(live), at: new Date().toISOString() };
  if (notNeeded) stamp.live_not_needed = String(notNeeded);
  if (waived) stamp.waived = String(waived);
  fs.writeFileSync(stampPath(cwd), `${JSON.stringify(stamp, null, 2)}\n`);
  return stamp;
}

function readStamp(cwd) {
  try { return JSON.parse(fs.readFileSync(stampPath(cwd), 'utf8')); } catch { return null; }
}

// May a PR be opened from cwd now? { ok, reason }.
function decide(cwd) {
  const s = readStamp(cwd);
  if (!s || !s.tree) return { ok: false, reason: 'no passing `npm run pr-check` recorded for this repo.' };
  if (s.tree !== headTree(cwd)) {
    return { ok: false, reason: 'HEAD has changed since the last passing `npm run pr-check` (or the checked work is not committed yet).' };
  }
  if (!s.live && !s.waived && !s.live_not_needed) {
    return { ok: false, reason: 'the last pr-check ran with --no-live; the live cases must pass too (only the owner can waive them).' };
  }
  return { ok: true, reason: '' };
}

// Drop quoted strings (commit messages, PR bodies) so a mention of `gh pr create` is not a call to it.
function stripQuotes(command) {
  return command.replace(/'[^']*'|"(?:\\[\s\S]|[^"\\])*"/g, "''");
}

// The simple commands in a shell line, quotes dropped and leading `env`/VAR=value assignments removed.
function segments(command) {
  return stripQuotes(command).split(/[;&|\n()]/)
    .map((seg) => seg.trim().replace(/^(?:(?:env|command)\s+)?(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*/, ''));
}

// Does this shell command open a pull request?
function opensPr(command) {
  return segments(command).some((s) => /^gh\s+(?:(?:-R|--repo)(?:\s+|=)\S+\s+)?pr\s+(?:create|new)(?:\s|$)/.test(s));
}

// Is this shell command Claude running the waiver, or writing the stamp? A mention (docs, a grep, a heredoc
// body inside quotes) is neither. This guards against an honest mistake, not an adversary: anything that can
// run code can write a file.
function bypasses(command) {
  const stamp = STAMP.replace(/[.]/g, '\\.');
  const write = new RegExp(`(?:>>?\\s*|^(?:tee|cp|mv|ln|install)\\s+.*)\\S*${stamp}`);
  return segments(command).some((s) => /^node\s+\S*pr-gate(?:\.js)?\s+waive\b/.test(s) || write.test(s));
}

function hook(raw) {
  let input;
  try { input = JSON.parse(raw); } catch {
    return { code: 2, message: 'sir pr-gate: could not read the hook input, so it cannot tell whether this opens a PR.' };
  }
  const command = (input.tool_input && input.tool_input.command) || '';
  const cwd = input.cwd || process.cwd();
  if (bypasses(command)) {
    return { code: 2, message: 'sir pr-gate: only the owner can waive pr-check or write its stamp; ask them to run `node scripts/pr-gate.js waive "<reason>"` in their own terminal.' };
  }
  if (!opensPr(command)) return { code: 0, message: '' };
  let d;
  try { d = decide(cwd); } catch (e) { d = { ok: false, reason: `could not check the stamp (${e.message.split('\n')[0]}).` }; }
  if (d.ok) return { code: 0, message: '' };
  return { code: 2, message: `sir pr-gate: PR blocked: ${d.reason} Run \`npm run pr-check\` on the committed work, then open the PR.` };
}

function main(argv) {
  const [cmd, ...rest] = argv;
  if (cmd === 'hook') {
    const r = hook(fs.readFileSync(0, 'utf8'));
    if (r.message) process.stderr.write(`${r.message}\n`);
    return r.code;
  }
  if (cmd === 'status') {
    const d = decide(process.cwd());
    console.log(d.ok ? 'A PR may be opened: pr-check passed on this tree.' : `No PR yet: ${d.reason}`);
    return d.ok ? 0 : 1;
  }
  if (cmd === 'waive') {
    const reason = rest.join(' ').trim();
    if (!reason) { console.error('usage: node scripts/pr-gate.js waive "<reason>"'); return 1; }
    writeStamp(process.cwd(), { live: false, tree: headTree(process.cwd()), waived: reason });
    console.log('Waived for the current HEAD: a PR may be opened from it without the live cases.');
    return 0;
  }
  console.error('usage: node scripts/pr-gate.js hook | status | waive "<reason>"');
  return 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { opensPr, bypasses, decide, writeStamp, readStamp, workingTree, headTree, stampPath, hook };
