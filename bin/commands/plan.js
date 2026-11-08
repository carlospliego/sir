'use strict';
const work = require('../../lib/work');
const plan = require('../../lib/plan');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('plan new', 'Scaffold planning docs (never overwrites): plan new <feature|initiative> <slug> [--title "..."]', (args, flags) => {
    const [kind, slug] = args;
    if (!['feature', 'initiative'].includes(kind)) throw new Error('kind must be feature or initiative');
    out(plan.scaffold(work.context(cwdOf(flags)), kind, slug, flags.title));
  });
  cmd('plan check', 'Structural check of a feature: stories ↔ ACs ↔ tasks, falsifiable ACs, no cycles', (args, flags) => {
    const r = plan.check(work.context(cwdOf(flags)), args[0]);
    out(r);
    return r.ok ? 0 : 1;
  });
  cmd('plan approve', 'Record a gate approval (committed with the plan): plan approve <slug> <spec|plan>', (args, flags) => {
    const cwd = cwdOf(flags);
    out(plan.approve(work.context(cwd), args[0], args[1], { cwd }));
  });
  cmd('plan status', 'Gate approvals (approved / not_approved / changed_since_approval), the stage to resume at, and whether HEAD moved since', (args, flags) => {
    const cwd = cwdOf(flags);
    out(plan.status(work.context(cwd), args[0], { cwd }));
  });
  cmd('plan briefs', 'Write work/briefs/<feature>.md for every feature in an initiative roadmap (never overwrites): plan briefs <initiative> [--source a.md,b/]', (args, flags) => {
    const source = typeof flags.source === 'string' ? flags.source.split(',').map((x) => x.trim()).filter(Boolean) : [];
    const r = plan.briefs(work.context(cwdOf(flags)), args[0], { source });
    out(r);
    return r.ok ? 0 : 1;
  });
  cmd('plan import', 'Create task contracts from tasks.json (dependency order, idempotent)', (args, flags) => {
    const r = plan.importTasks(work.context(cwdOf(flags)), args[0]);
    out(r);
    return r.ok ? 0 : 1;
  });
};
