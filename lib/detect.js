'use strict';
// Repo detection for /sir:init: the domain-neutral facts (name, prefix, default branch, git/GitHub,
// CLAUDE.md) plus whatever the active kit proposes — its default checks, and its own detection
// script when it has one (the software kit detects the stack). The user confirms everything.
const fs = require('fs');
const path = require('path');
const repo = require('./repo');
const kits = require('./kits');

function exists(root, f) { return fs.existsSync(path.join(root, f)); }

function slugPrefix(name) {
  const words = String(name).toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  let p = words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] || 'TASK').slice(0, 4);
  if (p.length < 2) p = (words.join('') + 'TASK').slice(0, 4);
  if (!/^[A-Z]/.test(p)) p = ('T' + p).slice(0, Math.max(4, p.length));
  return p.slice(0, 10);
}

function detect(root, kit = kits.load(null, kits.DEFAULT_ID)) {
  const name = path.basename(path.resolve(root));
  const checks = {};
  for (const [c, cmd] of Object.entries(kit.checks || {})) checks[c] = { command: cmd || null, source: cmd ? `kit:${kit.id}` : null, alternatives: [] };
  let found = { stacks: [], checks: {}, versioning: { scheme: 'none', files: [], changelog: exists(root, 'CHANGELOG.md') ? 'CHANGELOG.md' : null } };
  if (kit.detect && kit.detect.script) found = { ...found, ...require(path.join(kit.dir, kit.detect.script)).detect(root) };
  for (const [c, p] of Object.entries(found.checks || {})) {
    if (!checks[c] || !checks[c].command) checks[c] = p;
    else if (p.command && p.command !== checks[c].command) checks[c].alternatives.push({ command: p.command, source: p.source });
  }
  return {
    root: path.resolve(root),
    name,
    kit: kit.id,
    prefix: kit.prefix || slugPrefix(name),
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
