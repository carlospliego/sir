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

// The tree of a branch the PR names with --head (owner:branch → branch): the local branch, else origin's.
function branchTree(cwd, head) {
  const branch = head.includes(':') ? head.slice(head.indexOf(':') + 1) : head;
  for (const ref of [`refs/heads/${branch}`, `refs/remotes/origin/${branch}`]) {
    try { return gitOut(cwd, ['rev-parse', '--verify', '--quiet', `${ref}^{tree}`]); } catch { /* try the next */ }
  }
  return null;
}

// May a PR be opened now? { ok, reason }. With `head`, the PR is judged by that branch; otherwise by HEAD in cwd.
function decide(cwd, { head = null } = {}) {
  const s = readStamp(cwd);
  if (!s || !s.tree) return { ok: false, reason: 'no passing `npm run pr-check` recorded for this repo.' };
  if (head) {
    const tree = branchTree(cwd, head);
    if (!tree) return { ok: false, reason: `the PR's head branch "${head}" is not a local or origin branch, so the gate cannot tell what it holds.` };
    if (s.tree !== tree) return { ok: false, reason: `the PR's head branch "${head}" does not hold the tree the last passing \`npm run pr-check\` checked.` };
  } else if (s.tree !== headTree(cwd)) {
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

// Quote-aware split of a shell line into simple commands, each a list of words (quotes removed). A quoted
// string, such as a PR body, stays inside one word, so text in it is never read as a command.
function words(command) {
  const segs = [[]];
  let word = null;
  const end = () => { if (word !== null) { segs[segs.length - 1].push(word); word = null; } };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (c === "'") {
      const j = command.indexOf("'", i + 1);
      const stop = j < 0 ? command.length : j;
      word = (word || '') + command.slice(i + 1, stop);
      i = stop;
    } else if (c === '"') {
      let j = i + 1;
      let v = '';
      while (j < command.length && command[j] !== '"') {
        if (command[j] === '\\' && j + 1 < command.length) j++;
        v += command[j];
        j++;
      }
      word = (word || '') + v;
      i = j;
    } else if (c === '\\' && i + 1 < command.length) {
      word = (word || '') + command[++i];
    } else if (/[;&|\n()]/.test(c)) {
      end();
      segs.push([]);
    } else if (/\s/.test(c)) {
      end();
    } else {
      word = (word || '') + c;
    }
  }
  end();
  return segs.filter((w) => w.length);
}

const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const DYNAMIC = /[$`*?~]/;

// What a PR-opening command opens: the directory its `gh pr create` runs in (after any `cd` before it) and the
// --head branch it names. { dir, head } or { error } when it cannot tell.
function prTarget(command, cwd) {
  let dir = cwd;
  for (const w of words(command)) {
    let k = 0;
    while (k < w.length && (ASSIGNMENT.test(w[k]) || w[k] === 'env' || w[k] === 'command')) k++;
    const a = w.slice(k);
    if (a[0] === 'cd') {
      const to = a[1];
      if (!to || to === '-' || DYNAMIC.test(to)) return { error: `it cannot tell which directory \`cd ${to || ''}\` reaches (run the cd in its own call, then open the PR)` };
      dir = path.resolve(dir, to);
      if (!fs.existsSync(dir)) return { error: `\`cd ${to}\` goes to a directory that does not exist` };
    } else if (a[0] === 'gh' && opensPr(a.join(' '))) {
      let head = null;
      a.forEach((x, i) => {
        if (x === '--head' || x === '-H') head = a[i + 1] || null;
        else if (x.startsWith('--head=')) head = x.slice('--head='.length);
      });
      if (head && DYNAMIC.test(head)) return { error: `it cannot tell which branch \`--head ${head}\` names` };
      return { dir, head };
    }
  }
  return { dir, head: null };
}

// GAPS.md G21: on macOS `claude plugin eval`'s sandbox cannot run git, so sir's evals there see an empty repository.
// Does this shell command run it (directly or through `npm run eval`)?
function runsPluginEval(command) {
  return segments(command).some((s) => /^(?:\S*\/)?claude\s+(?:\S+\s+)*plugin\s+eval(?:\s|$)/.test(s) || /^npm\s+(?:run(?:-script)?\s+)?eval(?:\s|$)/.test(s));
}
const PLUGIN_EVAL_REFUSAL = 'sir pr-gate: `claude plugin eval` cannot run git on macOS (GAPS.md G21), so sir\'s evals there see an empty repository. Run cases through `node scripts/e2e.js <case>` (or `node scripts/catch-suite.js`) instead.';

function hook(raw, { platform = process.platform } = {}) {
  let input;
  try { input = JSON.parse(raw); } catch {
    return { code: 2, message: 'sir pr-gate: could not read the hook input, so it cannot tell whether this opens a PR.' };
  }
  const command = (input.tool_input && input.tool_input.command) || '';
  const cwd = input.cwd || process.cwd();
  if (bypasses(command)) {
    return { code: 2, message: 'sir pr-gate: only the owner can waive pr-check or write its stamp; ask them to run `node scripts/pr-gate.js waive "<reason>"` in their own terminal.' };
  }
  if (platform === 'darwin' && runsPluginEval(command)) return { code: 2, message: PLUGIN_EVAL_REFUSAL };
  if (!opensPr(command)) return { code: 0, message: '' };
  let d;
  const t = prTarget(command, cwd);
  if (t.error) return { code: 2, message: `sir pr-gate: PR blocked: ${t.error}, so the gate cannot tell what the PR holds.` };
  try { d = decide(t.dir, { head: t.head }); } catch (e) { d = { ok: false, reason: `could not check the stamp (${e.message.split('\n')[0]}).` }; }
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
  if (cmd === 'eval-guard') {
    if (process.platform !== 'darwin') return 0;
    console.error(PLUGIN_EVAL_REFUSAL);
    return 1;
  }
  console.error('usage: node scripts/pr-gate.js hook | status | waive "<reason>" | eval-guard');
  return 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { runsPluginEval, prTarget, words, opensPr, bypasses, decide, writeStamp, readStamp, workingTree, headTree, stampPath, hook };
