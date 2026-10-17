'use strict';
const fs = require('fs');
const ship = require('../../lib/ship');
const work = require('../../lib/work');
const journal = require('../../lib/journal');
const repo = require('../../lib/repo');
const { spawnSync } = require('child_process');

module.exports = ({ cmd, readInput, out, cwdOf }) => {
  cmd('ship plan', 'What would ship: done tasks, receipts, worktrees, branch, version, blockers (--bump patch|minor|major, --branch B)', (args, flags) => {
    const r = ship.plan(cwdOf(flags), { bumpKind: flags.bump || 'patch', branch: flags.branch || null });
    out(r);
    return r.ok ? 0 : 1;
  });
  cmd('ship prepare', 'Create the ship branch, merge task worktrees (--no-ff), archive tasks, changelog + version, stage by path', (args, flags) => {
    const r = ship.prepare(cwdOf(flags), { branch: flags.branch || null, version: flags.version || null, bumpKind: flags.bump || 'patch' });
    out(r);
    return r.ok ? 0 : 1;
  });
  cmd('ship commit', 'Commit staged ship changes with the user-approved message: ship commit --message-file F | --json {"message": "..."}', (args, flags) => {
    const message = flags['message-file'] ? fs.readFileSync(flags['message-file'], 'utf8') : (readInput(flags) || {}).message;
    const r = ship.commit(cwdOf(flags), { message });
    out(r);
    return r.ok ? 0 : 1;
  });
  cmd('ship verify', 'Independent pre-PR check from disk: ship verify --branch B', (args, flags) => {
    const r = ship.verify(cwdOf(flags), { branch: flags.branch });
    out(r);
    return r.ok ? 0 : 1;
  });
  cmd('ship shipped', 'Post-push predicates: remote head == local, PR exists, versions consistent: ship shipped --branch B [--pr-url U]', (args, flags) => {
    const r = ship.shipped(cwdOf(flags), { branch: flags.branch, prUrl: flags['pr-url'] || null });
    out(r);
    return r.ok ? 0 : 1;
  });
  cmd('ship pr', 'Open the PR idempotently (reuses an existing PR for the branch): ship pr --branch B --base main --title T --body-file F [--draft]', (args, flags) => {
    const cwd = cwdOf(flags);
    const ctx = work.context(cwd);
    const root = repo.mainRoot(cwd) || cwd;
    const branch = flags.branch;
    if (!branch || !flags.title) throw new Error('--branch and --title are required');
    const base = flags.base || ctx.config.project.default_branch;
    const view = () => {
      const v = spawnSync('gh', ['pr', 'view', branch, '--json', 'url,state,headRefName'], { cwd: root, encoding: 'utf8' });
      try { const j = JSON.parse(v.stdout); return j && j.url ? j : null; } catch { return null; }
    };
    const r = journal.once(ctx.runs, `ship-pr:${branch}`, 'ship-pr', () => {
      const existing = view();
      if (existing) return { ok: true, url: existing.url, created: false, state: existing.state };
      const a = ['pr', 'create', '--base', base, '--head', branch, '--title', flags.title];
      if (flags['body-file']) a.push('--body-file', flags['body-file']);
      if (flags.draft) a.push('--draft');
      const c = spawnSync('gh', a, { cwd: root, encoding: 'utf8' });
      if (c.status !== 0) return { ok: false, error: (c.stderr || c.stdout || '').trim().slice(0, 500) };
      const after = view();
      return after ? { ok: true, url: after.url, created: true, state: after.state } : { ok: false, error: 'gh pr create returned success but gh pr view cannot find the PR' };
    }, { by: flags.session || null });
    out({ ...r.result, replayed: r.replayed });
    return r.result.ok ? 0 : 1;
  });

  cmd('ship cleanup', 'Remove task worktrees whose branches are merged (never forced)', (args, flags) => {
    out(ship.cleanup(cwdOf(flags)));
  });
};
