'use strict';
const fs = require('fs');
const ship = require('../../lib/ship');
const work = require('../../lib/work');
const journal = require('../../lib/journal');
const repo = require('../../lib/repo');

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
    const github = require('../../lib/github');
    const r = journal.once(ctx.runs, `ship-pr:${branch}`, 'ship-pr', () => {
      const existing = github.findPr(root, branch).pr;
      if (existing && existing.url) return { ok: true, url: existing.url, created: false, state: existing.state };
      const body = flags['body-file'] ? require('fs').readFileSync(flags['body-file'], 'utf8') : '';
      const c = github.createPr(root, { branch, base, title: flags.title, body, draft: !!flags.draft });
      return c.ok ? { ok: true, url: c.pr.url, created: true, state: c.pr.state, via: c.via } : { ok: false, error: String(c.error).slice(0, 500) };
    }, { by: flags.session || null });
    out({ ...r.result, replayed: r.replayed });
    return r.result.ok ? 0 : 1;
  });

  cmd('ship cleanup', 'Remove task worktrees whose branches are merged (never forced)', (args, flags) => {
    out(ship.cleanup(cwdOf(flags)));
  });
};
