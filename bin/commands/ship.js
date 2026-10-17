'use strict';
const fs = require('fs');
const ship = require('../../lib/ship');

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
  cmd('ship cleanup', 'Remove task worktrees whose branches are merged (never forced)', (args, flags) => {
    out(ship.cleanup(cwdOf(flags)));
  });
};
