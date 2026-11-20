'use strict';
// Feature checkouts (5.26.0): a /sir:yolo run builds each feature in its own linked worktree at
// <main>/.claude/builds/<slug>, so several features build at once while the main checkout stays on the default
// branch. To sir a feature checkout is a main checkout of its own (lib/repo.js mainRoot): its config, work dir,
// .sir/runs and task worktrees are its own. When the feature merges, what its runs dir learned (traces, the gate's
// decisions, receipts, task and build state, review runs) is folded into the main checkout's, then the checkout is
// removed.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const repo = require('./repo');

function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const pathOf = (main, slug) => path.join(repo.buildsDir(main), slug);

// .claude/builds/ out of git status in a repository whose .gitignore predates it: the shared info/exclude.
function exclude(main) {
  const found = repo.findDotGit(main);
  const common = found ? (found.isFile ? repo.commonDirOf(found) : found.dotgit) : null;
  if (!common) return;
  const f = path.join(common, 'info', 'exclude');
  let text = '';
  try { text = fs.readFileSync(f, 'utf8'); } catch { text = ''; }
  if (/^\/?\.claude\/builds\/?\s*$/m.test(text)) return;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, `${text}${text && !text.endsWith('\n') ? '\n' : ''}.claude/builds/\n`);
}

// The feature checkout for `slug`, made when missing: detached at `base` (the default branch as origin has it), so
// the build creates build/<slug> there as it would in the main checkout. Returns {ok, root, created} or {ok:false}.
function ensure(main, slug, { base }) {
  if (!SLUG.test(String(slug))) return { ok: false, reason: `not a feature slug: ${slug}` };
  const root = pathOf(main, slug);
  if (repo.featureCheckoutOf(root, main) === real(root)) return { ok: true, root: real(root), created: false };
  if (fs.existsSync(root)) return { ok: false, reason: `${path.relative(main, root)} exists but is not a feature checkout: remove it` };
  exclude(main);
  fs.mkdirSync(path.dirname(root), { recursive: true });
  // A branch build/<slug> left by an earlier attempt is checked out there, so the build resumes on it.
  const br = `build/${slug}`;
  const has = git(main, ['rev-parse', '--verify', '--quiet', `refs/heads/${br}`]).code === 0;
  const r = has ? git(main, ['worktree', 'add', '-q', root, br]) : git(main, ['worktree', 'add', '-q', '--detach', root, base]);
  if (r.code !== 0) return { ok: false, reason: `git worktree add ${path.relative(main, root)}: ${r.err || r.out}` };
  return { ok: true, root: real(root), created: true, branch: has ? br : null };
}

function real(p) { try { return fs.realpathSync(p); } catch { return path.resolve(p); } }

// Logs that only grow: appended to the main checkout's. Directories of records: copied where the main checkout has
// none of that name. Locks, registries and markers are a live checkout's and are left behind.
const APPEND = /\.jsonl(\.1)?$/;
const COPY = ['receipts', 'tasks', 'build', 'review', 'ship', 'logs', 'fix', 'verify'];
function fold(root, main) {
  const from = path.join(root, '.sir', 'runs');
  const to = path.join(main, '.sir', 'runs');
  const out = { appended: [], copied: [] };
  if (!fs.existsSync(from) || real(from) === real(to)) return out;
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    const src = path.join(from, name);
    let st;
    try { st = fs.statSync(src); } catch { continue; }
    if (st.isFile() && APPEND.test(name)) {
      const text = fs.readFileSync(src, 'utf8');
      if (text) { fs.appendFileSync(path.join(to, name), text.endsWith('\n') ? text : `${text}\n`); out.appended.push(name); }
    } else if (st.isDirectory() && COPY.includes(name)) {
      copyMissing(src, path.join(to, name), out.copied, name);
    }
  }
  return out;
}

function copyMissing(src, dst, list, rel) {
  if (!fs.existsSync(dst)) {
    fs.cpSync(src, dst, { recursive: true });
    list.push(rel);
    return;
  }
  if (!fs.statSync(dst).isDirectory()) return;
  for (const n of fs.readdirSync(src)) {
    const s = path.join(src, n);
    const d = path.join(dst, n);
    if (!fs.existsSync(d)) { fs.cpSync(s, d, { recursive: true }); list.push(`${rel}/${n}`); } else if (fs.statSync(s).isDirectory()) copyMissing(s, d, list, `${rel}/${n}`);
  }
}

// Fold the checkout's records into the main checkout, then remove it and the task worktrees under it. Only a
// checkout under .claude/builds/ (sir's own) is ever removed.
function remove(main, slug, { foldRuns = true } = {}) {
  const root = pathOf(main, slug);
  if (!fs.existsSync(root)) return { ok: true, removed: false };
  if (repo.featureCheckoutOf(root, main) !== real(root)) return { ok: false, reason: `${path.relative(main, root)} is not a feature checkout` };
  const folded = foldRuns ? fold(real(root), main) : null;
  const inside = `${real(root)}${path.sep}`;
  const list = git(main, ['worktree', 'list', '--porcelain']).out.split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9));
  for (const wt of list) if (`${real(wt)}${path.sep}`.startsWith(inside) && real(wt) !== real(root)) git(main, ['worktree', 'remove', '--force', wt]);
  const r = git(main, ['worktree', 'remove', '--force', real(root)]);
  if (r.code !== 0) { try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* left */ } }
  git(main, ['worktree', 'prune']);
  return { ok: !fs.existsSync(root), removed: true, folded };
}

// Every feature checkout that exists now: slug -> root.
function list(main) {
  const dir = repo.buildsDir(main);
  const out = {};
  for (const n of (() => { try { return fs.readdirSync(dir); } catch { return []; } })()) {
    const root = path.join(dir, n);
    if (repo.featureCheckoutOf(root, main) === real(root)) out[n] = real(root);
  }
  return out;
}

module.exports = { ensure, fold, remove, list, pathOf, exclude };
