'use strict';
const path = require('path');
const work = require('../../lib/work');
const checks = require('../../lib/checks');
const detect = require('../../lib/detect');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('checks run', 'Run configured checks: checks run <test|lint|typecheck|build|format|all> [--cwd DIR] [--task ID]', (args, flags) => {
    const cwd = cwdOf(flags);
    const ctx = work.context(cwd);
    const names = !args[0] || args[0] === 'all' ? detect.CHECKS : args;
    const logsDir = path.join(ctx.runs, 'logs');
    const timeoutSec = flags.timeout ? parseInt(flags.timeout, 10) : 900;
    const results = names.map((name) => {
      if (!detect.CHECKS.includes(name)) return { name, result: 'error', error: `unknown check "${name}"` };
      return checks.run({ name, command: ctx.config.checks[name], cwd, logsDir, timeoutSec });
    });
    if (flags.task) {
      const prev = (work.getRunState(ctx, flags.task) || {}).checks || [];
      const byName = new Map(prev.map((c) => [c.name, c]));
      results.filter((r) => r.result !== 'skipped').forEach((r) => byName.set(r.name, { name: r.name, command: r.command, result: r.result, log: r.log }));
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
