'use strict';
// Repo detection for /sir:init: name, prefix, default branch, git/GitHub, CLAUDE.md, and the
// stack's proposed checks (lib/stack.js). The user confirms everything.
const fs = require('fs');
const path = require('path');
const repo = require('./repo');
const stack = require('./stack');

function exists(root, f) { return fs.existsSync(path.join(root, f)); }

function slugPrefix(name) {
  const words = String(name).toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  let p = words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] || 'TASK').slice(0, 4);
  if (p.length < 2) p = (words.join('') + 'TASK').slice(0, 4);
  if (!/^[A-Z]/.test(p)) p = ('T' + p).slice(0, Math.max(4, p.length));
  return p.slice(0, 10);
}

function detect(root) {
  const name = path.basename(path.resolve(root));
  const checks = {};
  for (const c of stack.CHECKS) checks[c] = { command: null, source: null, alternatives: [] };
  const found = { stacks: [], checks: {}, versioning: { scheme: 'none', files: [], changelog: exists(root, 'CHANGELOG.md') ? 'CHANGELOG.md' : null }, ...stack.detect(root) };
  for (const [c, p] of Object.entries(found.checks || {})) {
    if (!checks[c] || !checks[c].command) checks[c] = p;
    else if (p.command && p.command !== checks[c].command) checks[c].alternatives.push({ command: p.command, source: p.source });
  }
  return {
    root: path.resolve(root),
    name,
    prefix: slugPrefix(name),
    stacks: found.stacks,
    checks,
    versioning: found.versioning,
    default_branch: repo.detectDefaultBranch(root),
    is_git: !!repo.worktreeRoot(root),
    github_remote: /github\.com[:/]/.test(repo.git(root, ['remote', 'get-url', 'origin']) || ''),
    has_claude_md: exists(root, 'CLAUDE.md') || exists(root, '.claude/CLAUDE.md'),
  };
}

module.exports = { detect, slugPrefix };
