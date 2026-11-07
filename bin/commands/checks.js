'use strict';
const path = require('path');
const work = require('../../lib/work');
const checks = require('../../lib/checks');
const repo = require('../../lib/repo');
const { CHECKS } = require('../../lib/stack');

const NAME = /^[a-z][a-z0-9_-]{0,30}$/;

// `all` = every configured check except `setup`, which is reserved (it prepares a base worktree).
function namesFor(ctx, args) {
  if (args[0] && args[0] !== 'all') return args;
  return Object.keys(configuredOf(ctx)).filter((n) => n !== 'setup');
}

function withTask(command, task) { return command && command.includes('{task}') ? command.split('{task}').join(task) : command; }

// The standard check names are defaults (null = not configured); .sir/config.yaml wins.
function configuredOf(ctx) { return { ...Object.fromEntries(CHECKS.map((c) => [c, null])), ...(ctx.config.checks || {}) }; }

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('checks run', 'Run configured checks: checks run <name…|all> [--cwd DIR] [--task ID] [--timeout SEC] ({task} in a command is the task id; a failure with a task base_commit is re-run there and marked pre_existing; all skips checks.setup)', (args, flags) => {
    const cwd = cwdOf(flags);
    const ctx = work.context(cwd);
    const names = namesFor(ctx, args);
    const logsDir = path.join(ctx.runs, 'logs');
    const timeoutSec = flags.timeout ? parseInt(flags.timeout, 10) : 900;
    const configured = configuredOf(ctx);
    const validTask = !!flags.task && /^[A-Z][A-Z0-9]{1,9}-\d{2,6}$/.test(flags.task);
    const baseCommit = flags.task ? (work.getRunState(ctx, flags.task) || {}).base_commit : null;
    const results = names.map((name) => {
      if (!NAME.test(name) || !(name in configured)) return { name, result: 'error', error: `unknown check "${name}" (configured: ${Object.keys(configured).join(', ') || 'none'})` };
      let command = configured[name];
      if (command && command.includes('{task}')) {
        if (!validTask) return { name, command, result: 'error', error: `checks.${name} needs a task id (--task <ID>)` };
        command = withTask(command, flags.task);
      }
      const r = checks.run({ name, command, cwd, logsDir, timeoutSec });
      if (r.result !== 'fail' || !baseCommit || name === 'setup') return r;
      const setup = configured.setup && (!configured.setup.includes('{task}') || validTask) ? withTask(configured.setup, flags.task) : null;
      const subdir = repo.git(cwd, ['rev-parse', '--show-prefix']) || '';
      return { ...r, ...checks.baseline({ root: ctx.root, base: baseCommit, name, command, setup, runsDir: ctx.runs, timeoutSec, subdir }) };
    });
    if (flags.task) {
      const prev = (work.getRunState(ctx, flags.task) || {}).checks || [];
      const byName = new Map(prev.map((c) => [c.name, c]));
      results.filter((r) => r.result !== 'skipped' && r.result !== 'error').forEach((r) => byName.set(r.name, { name: r.name, command: r.command, result: r.result, log: r.log, ...('pre_existing' in r ? { pre_existing: r.pre_existing } : {}) }));
      work.setRunState(ctx, flags.task, { checks: [...byName.values()] });
    }
    const failed = results.filter((r) => r.result === 'fail' || r.result === 'error');
    out({ ok: failed.length === 0, results });
    return failed.length ? 1 : 0;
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
