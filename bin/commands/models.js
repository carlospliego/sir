'use strict';
const work = require('../../lib/work');
const models = require('../../lib/models');
const trace = require('../../lib/trace');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('models route', 'Model per sir agent (null = inherit): pass it as the Agent tool "model" parameter', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    out(models.route(ctx.config, ctx.kit));
  });
  cmd('models used', 'Models actually used by subagents, from traces: models used [--task ID]', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const rows = trace.read(ctx).filter((r) => r.subagent_type && (!flags.task || r.task_id === flags.task));
    const used = {};
    for (const r of rows) (used[r.subagent_type] = used[r.subagent_type] || new Set()).add(r.model || 'inherit');
    out(Object.fromEntries(Object.entries(used).map(([k, v]) => [k, [...v]])));
  });
};
