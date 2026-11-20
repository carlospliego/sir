'use strict';
const fs = require('fs');
const path = require('path');
const work = require('../../lib/work');
const checks = require('../../lib/checks');
const { CHECKS } = require('../../lib/stack');
const repo = require('../../lib/repo');

// The resource locks: the main checkout of the --cwd repository. A --cwd copy in no repository (a mutant under
// $TMPDIR, with its own copy of .sir/config.yaml) locks in the main checkout of the session that runs it.
function locksDirFor(ctx, flags) {
  if (flags.cwd && !repo.mainRoot(path.resolve(flags.cwd))) {
    const main = repo.mainRoot(process.cwd());
    if (main && fs.existsSync(path.join(main, '.sir', 'config.yaml'))) return checks.locksDirOf(repo.runsDir(process.cwd()));
  }
  return checks.locksDirOf(ctx.runs);
}

// The standard check names are defaults (null = not configured); .sir/config.yaml wins.
function configuredOf(ctx) { return { ...Object.fromEntries(CHECKS.map((c) => [c, null])), ...(ctx.config.checks || {}) }; }

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('checks run', 'Run configured checks: checks run <name…|all> [--cwd DIR] [--task ID] [--timeout SEC] ({task} in a command is the task id; a failure with a task base_commit is re-run there and marked pre_existing; all skips checks.setup)', (args, flags) => {
    const cwd = cwdOf(flags);
    const ctx = work.context(cwd);
    const baseCommit = flags.task ? (work.getRunState(ctx, flags.task) || {}).base_commit : null;
    const results = checks.runWithBaseline({
      root: ctx.root, cwd, runsDir: ctx.runs, configured: configuredOf(ctx), resources: ctx.config.check_resources || {}, locksDir: locksDirFor(ctx, flags), names: args, task: flags.task || null, baseCommit,
      timeoutSec: flags.timeout ? parseInt(flags.timeout, 10) : undefined,
    });
    if (flags.task) {
      const prev = (work.getRunState(ctx, flags.task) || {}).checks || [];
      const byName = new Map(prev.map((c) => [c.name, c]));
      results.filter((r) => r.result !== 'skipped' && r.result !== 'error').forEach((r) => byName.set(r.name, checks.record(r)));
      work.setRunState(ctx, flags.task, { checks: [...byName.values()] });
    }
    const failed = results.filter((r) => r.result === 'fail' || r.result === 'error');
    out({ ok: failed.length === 0, results });
    return failed.length ? 1 : 0;
  });

  cmd('checks install', 'Install the project\'s dependencies in the main checkout: checks.setup, else the lockfile\'s install, once per lockfile', () => {
    const r = require('../../lib/deps').ensure(work.context(cwdOf({})), { force: true });
    out({ ok: !r.ran || r.result === 'pass', ...r });
    return r.ran && r.result !== 'pass' ? 1 : 0;
  });

  cmd('enumerate', 'Run an AC\'s human-authored enumerate gate from the contract: enumerate <ID> <index> [--cwd DIR]', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const [id, idxRaw] = args;
    const t = work.load(ctx, id);
    if (!t.parsed) throw new Error(`no contract for ${id}`);
    const ac = t.parsed.acceptance_criteria.find((a) => a.index === parseInt(idxRaw, 10));
    if (!ac) throw new Error(`AC${idxRaw} not found in ${id}`);
    if (!ac.enumerate) throw new Error(`AC${ac.index} has no enumerate: line (only a human adds those)`);
    const state = work.getRunState(ctx, id) || {};
    const cwd = flags.cwd ? path.resolve(flags.cwd) : state.worktree || ctx.root;
    const r = checks.enumerate({ command: ac.enumerate, cwd, logsDir: path.join(ctx.runs, 'logs'), label: `${id}-ac${ac.index}` });
    out({ id, index: ac.index, command: ac.enumerate, cwd, ...r });
  });
};
