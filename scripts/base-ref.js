'use strict';
// What pr-check and the catch suite compare a branch with, and where the catch suite records its passes.
// Local `main` goes stale when a merge is not pulled: on 2026-11-09 the 5.5.0 release diffed against a main one
// merge behind, counted the merged G6 files as its own and reran the catch suite ($9.01). So the base is
// origin/main whenever local main is behind it (or missing), and local main when it holds commits the remote lacks.
const path = require('path');
const { spawnSync } = require('child_process');

const git = (cwd, args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
const has = (cwd, ref) => git(cwd, ['rev-parse', '--verify', '-q', `${ref}^{commit}`]).status === 0;

function baseRef(cwd) {
  const local = has(cwd, 'main');
  const remote = has(cwd, 'origin/main');
  if (remote && (!local || git(cwd, ['merge-base', '--is-ancestor', 'main', 'origin/main']).status === 0)) return 'origin/main';
  return local ? 'main' : null;
}

// The main checkout's .sir/runs/catch-passes.json, the same file from every worktree of the repository.
function passesFile(cwd) {
  const r = git(cwd, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const common = r.status === 0 ? r.stdout.trim() : path.join(cwd, '.git');
  return path.join(path.dirname(common), '.sir', 'runs', 'catch-passes.json');
}

module.exports = { baseRef, passesFile };
