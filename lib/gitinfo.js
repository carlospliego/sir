'use strict';
// Git facts the skills need, computed deterministically.
const repo = require('./repo');

const SIR_OWNED = (p, work) => p.startsWith('.sir/') || p.startsWith('.claude/worktrees/') || p.startsWith('.claude/builds/') || p === '.gitignore' || p === 'CLAUDE.md' || p.startsWith(`${work}/`);

function porcelain(cwd) {
  const out = repo.git(cwd, ['status', '--porcelain=v1', '--untracked-files=all'], { trim: false });
  if (out == null) return null;
  return out.split('\n').filter(Boolean).map((l) => ({ status: l.slice(0, 2), path: l.slice(3).replace(/^"|"$/g, '').split(' -> ').pop() }));
}

// Sync pre-flight: where the current branch stands against its upstream. Outside sir state, tracked
// changes (modified, staged, deleted, renamed) are `dirty_outside_sir`; untracked files are listed apart in
// `untracked_outside_sir`: nothing sir does stages them, so they are not a reason to stop.
function preflight(cwd, { work = 'work', fetch = true } = {}) {
  const branch = repo.currentBranch(cwd);
  const changes = porcelain(cwd) || [];
  const outsideAll = changes.filter((c) => !SIR_OWNED(c.path, work));
  const outside = outsideAll.filter((c) => c.status !== '??');
  const untracked = outsideAll.filter((c) => c.status === '??');
  let fetched = null;
  if (fetch) fetched = repo.git(cwd, ['fetch', '--quiet']) !== null;
  const upstream = repo.git(cwd, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  let ahead = 0;
  let behind = 0;
  if (upstream) {
    const lr = repo.git(cwd, ['rev-list', '--left-right', '--count', `HEAD...${upstream}`]);
    if (lr) [ahead, behind] = lr.split(/\s+/).map(Number);
  }
  let state = 'no_upstream';
  if (upstream) state = ahead && behind ? 'diverged' : behind ? 'behind' : ahead ? 'ahead' : 'up_to_date';
  if (fetch && fetched === false && upstream) state = 'fetch_failed';
  return {
    branch, upstream, state, ahead, behind,
    clean: changes.length === 0,
    dirty_outside_sir: outside.map((c) => c.path),
    untracked_outside_sir: untracked.map((c) => c.path),
    can_fast_forward: state === 'behind' && outside.length === 0,
    head: repo.headCommit(cwd),
  };
}

// Files changed in a worktree relative to a base commit, including uncommitted and untracked.
// sir's own state (work/, .sir/) is excluded unless includeSir is set: it is bookkeeping, not the change.
function changedFiles(cwd, base, { work = 'work', includeSir = false } = {}) {
  const files = new Set();
  if (base) {
    const d = repo.git(cwd, ['diff', '--name-only', base]);
    if (d) d.split('\n').filter(Boolean).forEach((f) => files.add(f));
  }
  (porcelain(cwd) || []).forEach((c) => files.add(c.path));
  return [...files].filter((f) => includeSir || !(f.startsWith('.sir/') || f.startsWith(`${work}/`))).sort();
}

function diffStat(cwd, base, opts = {}) {
  const work = opts.work || 'work';
  const keep = (f) => opts.includeSir || !(f.startsWith('.sir/') || f.startsWith(`${work}/`));
  const ns = repo.git(cwd, ['diff', '--numstat', base || 'HEAD']) || '';
  let added = 0;
  let removed = 0;
  ns.split('\n').filter(Boolean).forEach((l) => {
    const [a, r, f] = l.split('\t');
    if (!keep(f)) return;
    added += Number(a) || 0;
    removed += Number(r) || 0;
  });
  for (const c of porcelain(cwd) || []) {
    if (c.status === '??' && keep(c.path)) {
      try { added += require('fs').readFileSync(require('path').join(cwd, c.path), 'utf8').split('\n').length; } catch { /* binary or gone */ }
    }
  }
  return { files: changedFiles(cwd, base, opts), added, removed };
}

module.exports = { porcelain, preflight, changedFiles, diffStat, SIR_OWNED };
