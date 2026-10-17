'use strict';
// Repository discovery: git roots, branches, and the sir config/state locations.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function git(cwd, args, { allowFail = true, trim = true } = {}) {
  try {
    const out = execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 });
    return trim ? out.trim() : out;
  } catch (e) {
    if (allowFail) return null;
    throw e;
  }
}

// Filesystem fallbacks: the git binary can be unavailable or sandboxed (e.g. macOS xcrun shims
// that cannot write their cache). Discovery must still work from .git on disk.
function findDotGit(start) {
  let dir = path.resolve(start);
  for (;;) {
    const p = path.join(dir, '.git');
    if (fs.existsSync(p)) return { root: dir, dotgit: p, isFile: fs.statSync(p).isFile() };
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function gitDirOf(found) {
  if (!found) return null;
  if (!found.isFile) return found.dotgit;
  const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(found.dotgit, 'utf8'));
  return m ? path.resolve(found.root, m[1].trim()) : null;
}

// Top of the current working tree (a linked worktree returns its own root).
function worktreeRoot(cwd) {
  const r = git(cwd, ['rev-parse', '--show-toplevel']);
  if (r) return r;
  const found = findDotGit(cwd);
  return found ? found.root : null;
}

// Root of the main checkout, even when cwd is inside a linked worktree.
function mainRoot(cwd) {
  let common = git(cwd, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  if (!common) {
    const found = findDotGit(cwd);
    if (!found) return null;
    if (!found.isFile) return found.root;
    const gd = gitDirOf(found);
    // Linked worktree: <main>/.git/worktrees/<name>
    common = gd && /[\\/]worktrees[\\/][^\\/]+$/.test(gd) ? path.dirname(path.dirname(gd)) : null;
    if (!common) return found.root;
  }
  if (path.basename(common) === '.git') return path.dirname(common);
  return worktreeRoot(cwd);
}

function currentBranch(cwd) {
  const b = git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (b && b !== 'HEAD') return b;
  // Unborn branch (no commits yet).
  const s = git(cwd, ['symbolic-ref', '--short', 'HEAD']);
  if (s) return s;
  try {
    const head = fs.readFileSync(path.join(gitDirOf(findDotGit(cwd)), 'HEAD'), 'utf8');
    const m = /^ref:\s*refs\/heads\/(.+)$/m.exec(head);
    return m ? m[1].trim() : null;
  } catch { return null; }
}

function headCommit(cwd) {
  return git(cwd, ['rev-parse', 'HEAD']);
}

function detectDefaultBranch(cwd) {
  const remoteHead = git(cwd, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
  if (remoteHead) return remoteHead.replace(/^origin\//, '');
  for (const b of ['main', 'master', 'trunk', 'develop']) {
    if (git(cwd, ['rev-parse', '--verify', '--quiet', `refs/heads/${b}`])) return b;
  }
  const gd = gitDirOf(findDotGit(cwd));
  if (gd) {
    try {
      const m = /refs\/remotes\/origin\/(.+)/.exec(fs.readFileSync(path.join(gd, 'refs', 'remotes', 'origin', 'HEAD'), 'utf8'));
      if (m) return m[1].trim();
    } catch { /* no remote HEAD */ }
    for (const b of ['main', 'master', 'trunk', 'develop']) if (fs.existsSync(path.join(gd, 'refs', 'heads', b))) return b;
    try {
      const packed = fs.readFileSync(path.join(gd, 'packed-refs'), 'utf8');
      for (const b of ['main', 'master', 'trunk', 'develop']) if (packed.includes(` refs/heads/${b}\n`)) return b;
    } catch { /* no packed refs */ }
  }
  // Never fall back to the current branch: that would make every feature branch "the default".
  const init = git(cwd, ['config', '--get', 'init.defaultBranch']);
  return init || 'main';
}

// Walk up from `start` to the first directory containing .sir/config.yaml.
function findSirRoot(start) {
  let dir = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(dir, '.sir', 'config.yaml'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// Where machine state lives: always the main checkout's .sir/runs, so worktrees share it.
function runsDir(cwd) {
  const root = mainRoot(cwd) || findSirRoot(cwd) || path.resolve(cwd);
  return path.join(root, '.sir', 'runs');
}

module.exports = { git, findDotGit, gitDirOf, worktreeRoot, mainRoot, currentBranch, headCommit, detectDefaultBranch, findSirRoot, runsDir };
