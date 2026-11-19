'use strict';
const fs = require('fs');
const ship = require('../../lib/ship');
const work = require('../../lib/work');
const journal = require('../../lib/journal');
const repo = require('../../lib/repo');

module.exports = ({ cmd, readInput, out, cwdOf }) => {
  cmd('ship plan', 'What would ship: done tasks, receipts, worktrees, branch, version, blockers (--bump patch|minor|major | --no-bump to keep the current version, --branch B)', (args, flags) => {
    const r = ship.plan(cwdOf(flags), { bumpKind: flags.bump || 'patch', branch: flags.branch || null, noBump: !!flags['no-bump'] });
    out(r);
    return r.ok ? 0 : 1;
  });
  cmd('ship prepare', 'Create the ship branch, merge task worktrees (--no-ff), archive tasks, changelog + version, stage by path (--bump patch|minor|major | --version X | --no-bump to keep the current version, --branch B)', (args, flags) => {
    if (flags['no-bump'] && flags.version) { out({ error: 'usage: ship prepare [--bump K | --version X | --no-bump] [--branch B]; --no-bump keeps the current version, so it cannot be combined with --version' }); return 2; }
    const r = ship.prepare(cwdOf(flags), { branch: flags.branch || null, version: flags.version || null, bumpKind: flags.bump || 'patch', noBump: !!flags['no-bump'] });
    out(r);
    return r.ok ? 0 : 1;
  });
  cmd('ship commit', 'Commit staged ship changes with the user-approved message: ship commit --message-file F | --json {"message": "...", "paths": [...]} [--paths a,b] (stage and commit exactly these literal files, no globs or :magic; never .sir/runs/; exit 2 on a bad paths list)', (args, flags) => {
    const input = flags.json !== undefined ? readInput(flags) || {} : {};
    const message = flags['message-file'] ? fs.readFileSync(flags['message-file'], 'utf8') : input.message;
    const usage = 'usage: ship commit --message-file F | --json {"message": "...", "paths": ["a", ...]} [--paths a,b]; paths are a non-empty list of literal file paths';
    // --paths wins over a JSON `paths`; either, once given, must be a non-empty list of non-empty strings.
    let paths;
    if (flags.paths !== undefined) paths = typeof flags.paths === 'string' ? flags.paths.split(',').map((p) => p.trim()).filter(Boolean) : null;
    else if (Object.prototype.hasOwnProperty.call(input, 'paths')) paths = input.paths;
    if (paths !== undefined && !ship.validPaths(paths)) { out({ error: usage }); return 2; }
    const r = ship.commit(cwdOf(flags), { message, paths: paths || null });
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
  const READY_USAGE = 'usage: ship ready --pr N [--wait] [--interval S] [--timeout S]';
  cmd('ship ready', `Is the open PR ready to merge? ship ready --pr N [--wait] [--interval S (default ${ship.READY_INTERVAL_SEC}, min ${ship.READY_MIN_INTERVAL_SEC})] [--timeout S (default ${ship.READY_TIMEOUT_SEC})]; exit 0 ready (or merged), 1 not ready (reasons, incl. closed), 2 usage error (bad flags; no reasons), 3 checks still running (incl. no checks within 120 s of a push), 4 PR unreadable`, (args, flags) => {
    // Bad flags are a usage error (exit 2), never a thrown error: exit 1 means "not ready" to /sir:ship.
    const seconds = (name, dflt, min) => {
      const v = flags[name];
      if (v === undefined) return { value: dflt };
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      if (!Number.isFinite(n)) return { error: `${READY_USAGE}: --${name} needs a number of seconds` };
      if (n < min) return { error: `${READY_USAGE}: --${name} must be at least ${min} s` };
      return { value: n };
    };
    if (!flags.pr || flags.pr === true || !/^\d+$/.test(String(flags.pr))) { out({ error: READY_USAGE }); return 2; }
    const interval = seconds('interval', ship.READY_INTERVAL_SEC, ship.READY_MIN_INTERVAL_SEC);
    const timeout = seconds('timeout', ship.READY_TIMEOUT_SEC, 0);
    const bad = interval.error || timeout.error;
    if (bad) { out({ error: bad }); return 2; }
    const r = ship.ready(cwdOf(flags), { pr: Number(flags.pr), wait: !!flags.wait, intervalSec: interval.value, timeoutSec: timeout.value });
    ship.recordReady(cwdOf(flags), r); // read by `ship repair`
    out(r);
    return r.exit;
  });
  cmd('ship repair', 'Record one CI repair attempt before making it: ship repair --branch B [--status]; reads the last `ship ready` result and returns the checks to repair; exit 1 (nothing recorded) past verify.repair_cap, when every failing check is pre_existing: true, for any other reason (conflict, behind, ...), or for a ship ready result that is for another HEAD or already used; --status only reports the attempts; exit 2 usage error', (args, flags) => {
    if (!flags.branch || flags.branch === true) { out({ error: 'usage: ship repair --branch B [--status]' }); return 2; }
    const r = ship.repair(cwdOf(flags), { branch: flags.branch, record: !flags.status });
    out(r);
    return r.ok ? 0 : 1;
  });
  cmd('ship pr','Open the PR idempotently (reuses an existing PR for the branch): ship pr --branch B --base main --title T --body-file F [--draft]', (args, flags) => {
    const cwd = cwdOf(flags);
    const ctx = work.context(cwd);
    const root = repo.mainRoot(cwd) || cwd;
    const alone = require('../../lib/readiness').needsOwnCall(root, 'sir ship pr');
    if (alone) { out(alone); return 1; }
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
    const r = ship.cleanup(cwdOf(flags));
    out(r);
    return r.sandboxed ? 1 : 0;
  });
};
