'use strict';
// Rollback points for kits that work on a branch in the main checkout (isolation: branch):
// `workBranch` moves off the default branch onto the kit's work branch; `checkpoint` commits the
// gate's paths after a task passes its gate. Never on the default branch, never anything else.
const { spawnSync } = require('child_process');
const repo = require('./repo');
const kits = require('./kits');

function run(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${(r.stderr || r.stdout || '').trim().split('\n')[0]}`);
  return r.stdout.trim();
}

// `name` (a kit skill's choice, e.g. one branch per book) overrides the kit's branch and also moves
// off another work branch; without it, any non-default branch is kept.
function workBranch(ctx, { name: wanted = null } = {}) {
  const p = kits.producer(ctx.kit);
  const def = ctx.config.project.default_branch;
  const current = repo.currentBranch(ctx.root);
  if (wanted && !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(wanted)) throw new Error(`invalid branch name "${wanted}"`);
  if (current && (wanted ? current === wanted : current !== def)) return { branch: current, created: false, switched: false };
  const name = wanted || p.branch || 'sir/work';
  if (name === def) throw new Error(`the kit's work branch "${name}" is the default branch`);
  const exists = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${name}`], { cwd: ctx.root }).status === 0;
  run(ctx.root, exists ? ['switch', name] : ['switch', '-c', name]);
  return { branch: name, created: !exists, switched: true };
}

function checkpoint(ctx, id, { message = null, paths = null } = {}) {
  const def = ctx.config.project.default_branch;
  const branch = repo.currentBranch(ctx.root);
  if (!branch) throw new Error('not on a branch (detached HEAD)');
  if (branch === def) throw new Error(`refusing to checkpoint on the default branch ${def}; run sir git work-branch first`);
  const g = kits.gate(ctx.kit, 'task');
  const globs = paths || (g && g.checkpoint) || null;
  if (!globs || !globs.length) throw new Error(`kit ${ctx.kit.id} defines no checkpoint paths for the task gate`);
  // A glob that matches nothing yet (e.g. a folder this repo has not created) is not an error.
  for (const x of globs) {
    const r = spawnSync('git', ['add', '-A', '--', `:(glob)${x}`], { cwd: ctx.root, encoding: 'utf8' });
    if (r.status !== 0 && !/did not match any files/.test(r.stderr || '')) throw new Error(`git add ${x}: ${(r.stderr || '').trim()}`);
  }
  const staged = run(ctx.root, ['diff', '--cached', '--name-only']).split('\n').filter(Boolean);
  if (!staged.length) return { committed: false, branch, files: [] };
  run(ctx.root, ['commit', '-q', '-m', `checkpoint(${id}): ${message || 'gate passed'}`]);
  return { committed: true, branch, sha: run(ctx.root, ['rev-parse', 'HEAD']), files: staged };
}

module.exports = { workBranch, checkpoint };
