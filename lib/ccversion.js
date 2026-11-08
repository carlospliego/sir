'use strict';
// The minimum Claude Code version sir supports (GAPS.md G15). 2.1.319 fixed a sandbox escape when creating
// a worktree (sir runs every task in one), two Bash permission bypasses (an environment prefix, a `sed`
// command in accept-edits and auto mode), and `claude -p` in auto mode exiting 0 when its actions were refused.
// Raise it when a release fixes something sir depends on, and say why here.
const { spawnSync } = require('child_process');

const MIN_CLAUDE_CODE = '2.1.319';

function parse(text) {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(text || ''));
  return m ? `${m[1]}.${m[2]}.${m[3]}` : null;
}

function compare(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

// The installed version, from `claude --version`; null when claude is missing or says nothing parseable.
function detect() {
  try {
    const r = spawnSync('claude', ['--version'], { encoding: 'utf8', timeout: 5000 });
    return r.status === 0 ? parse(r.stdout) : null;
  } catch {
    return null;
  }
}

// ok: at or above the minimum. too_old: below it. unknown: claude could not be asked (never blocks).
function check(version = detect()) {
  if (!version) return { ok: true, version: null, min: MIN_CLAUDE_CODE, status: 'unknown' };
  const ok = compare(version, MIN_CLAUDE_CODE) >= 0;
  return { ok, version, min: MIN_CLAUDE_CODE, status: ok ? 'ok' : 'too_old' };
}

function message(c) {
  if (c.status === 'too_old') return `Claude Code ${c.version} is older than ${c.min}, the minimum sir supports (it fixes a worktree sandbox escape and permission bypasses); update Claude Code`;
  if (c.status === 'unknown') return `Claude Code version unknown (\`claude --version\` gave nothing); sir needs ${c.min} or later`;
  return null;
}

module.exports = { MIN_CLAUDE_CODE, parse, compare, detect, check, message };
