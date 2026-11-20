'use strict';
// Repository discovery: git roots, branches, and the sir config/state locations.
//
// Filesystem first: hooks run on every tool call, and each git subprocess costs ~10 ms. Roots,
// HEAD and default-branch detection are read from .git on disk; the git binary is only used for
// what files cannot answer cheaply (commits, diffs) or as a last resort. This also keeps sir
// working where the git binary is unavailable or sandboxed.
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

function real(p) { try { return fs.realpathSync(p); } catch { return path.resolve(p); } }

function findDotGit(start) {
  let dir = path.resolve(start);
  for (;;) {
    const p = path.join(dir, '.git');
    let st = null;
    try { st = fs.statSync(p); } catch { /* keep walking */ }
    if (st) return { root: real(dir), dotgit: p, isFile: st.isFile() };
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// The per-worktree git dir (for a linked worktree: <main>/.git/worktrees/<name>).
function gitDirOf(found) {
  if (!found) return null;
  if (!found.isFile) return found.dotgit;
  try {
    const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(found.dotgit, 'utf8'));
    return m ? path.resolve(found.root, m[1].trim()) : null;
  } catch { return null; }
}

// The shared git dir (refs, packed-refs, config) for the main checkout and its worktrees.
function commonDirOf(found) {
  const gd = gitDirOf(found);
  if (!gd) return null;
  try { return path.resolve(gd, fs.readFileSync(path.join(gd, 'commondir'), 'utf8').trim()); } catch { return gd; }
}

// Top of the current working tree (a linked worktree returns its own root).
function worktreeRoot(cwd) {
  const found = findDotGit(cwd);
  if (found) return found.root;
  return git(cwd, ['rev-parse', '--show-toplevel']);
}

// The repository's main checkout (git's), even inside a linked worktree or a feature checkout.
function repoMain(cwd) {
  const found = findDotGit(cwd);
  if (!found) {
    const common = git(cwd, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
    return common && path.basename(common) === '.git' ? path.dirname(common) : null;
  }
  if (!found.isFile) return found.root;
  const common = commonDirOf(found);
  if (common && path.basename(common) === '.git') return real(path.dirname(common));
  return found.root; // submodule or unusual layout: this tree is its own root
}

// Where a /sir:yolo run builds a feature while others build too (5.26.0): a linked worktree sir makes at
// <main>/.claude/builds/<slug>. To sir it is a main checkout of its own (config, work dir, .sir/runs, task
// worktrees under it, the gate's repository root), so a build runs there exactly as it runs in the main checkout.
// What the whole repository shares (the yolo run, resource locks, the task-ID counter) uses repoMain.
const BUILDS = ['.claude', 'builds'];
function buildsDir(main) { return path.join(main, ...BUILDS); }
function featureCheckoutOf(cwd, main = repoMain(cwd)) {
  if (!main) return null;
  const rel = path.relative(buildsDir(real(main)), real(path.resolve(cwd)));
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  const root = path.join(buildsDir(real(main)), rel.split(path.sep)[0]);
  return fs.existsSync(path.join(root, '.git')) ? root : null;
}

// Root of the checkout sir works in: the main checkout, even when cwd is inside a linked worktree (a task
// worktree), or the feature checkout that holds cwd.
function mainRoot(cwd) {
  const main = repoMain(cwd);
  if (!main) return main;
  return featureCheckoutOf(cwd, main) || main;
}

function readHead(cwd) {
  const gd = gitDirOf(findDotGit(cwd));
  if (!gd) return null;
  try { return fs.readFileSync(path.join(gd, 'HEAD'), 'utf8').trim(); } catch { return null; }
}

function currentBranch(cwd) {
  const head = readHead(cwd);
  if (head) {
    const m = /^ref:\s*refs\/heads\/(.+)$/.exec(head);
    if (m) return m[1].trim();
    if (/^[0-9a-f]{40,64}$/.test(head)) return 'HEAD'; // detached
  }
  const b = git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (b && b !== 'HEAD') return b;
  return git(cwd, ['symbolic-ref', '--short', 'HEAD']) || b;
}

function headCommit(cwd) {
  return git(cwd, ['rev-parse', 'HEAD']);
}

function refExists(common, name) {
  if (fs.existsSync(path.join(common, 'refs', 'heads', name))) return true;
  try { return fs.readFileSync(path.join(common, 'packed-refs'), 'utf8').includes(` refs/heads/${name}\n`); } catch { return false; }
}

function detectDefaultBranch(cwd) {
  const common = commonDirOf(findDotGit(cwd));
  if (common) {
    try {
      const m = /refs\/remotes\/origin\/(.+)/.exec(fs.readFileSync(path.join(common, 'refs', 'remotes', 'origin', 'HEAD'), 'utf8'));
      if (m) return m[1].trim();
    } catch { /* no remote HEAD */ }
    for (const b of ['main', 'master', 'trunk', 'develop']) if (refExists(common, b)) return b;
    try {
      const m = /\[init\][^[]*defaultBranch\s*=\s*(\S+)/.exec(fs.readFileSync(path.join(common, 'config'), 'utf8'));
      if (m) return m[1];
    } catch { /* no repo config */ }
  } else {
    const remoteHead = git(cwd, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
    if (remoteHead) return remoteHead.replace(/^origin\//, '');
  }
  // Never fall back to the current branch: that would make every feature branch "the default".
  const home = require('os').homedir();
  const xdg = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
  for (const f of [path.join(home, '.gitconfig'), path.join(xdg, 'git', 'config')]) {
    try {
      const m = /\[init\][^[]*defaultBranch\s*=\s*(\S+)/.exec(fs.readFileSync(f, 'utf8'));
      if (m) return m[1];
    } catch { /* no such file */ }
  }
  return 'main';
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

module.exports = { git, findDotGit, gitDirOf, commonDirOf, worktreeRoot, mainRoot, repoMain, featureCheckoutOf, buildsDir, BUILDS, currentBranch, headCommit, detectDefaultBranch, findSirRoot, runsDir };
