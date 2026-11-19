'use strict';
const retro = require('../../lib/retro');

module.exports = ({ cmd, readInput, out, cwdOf, today }) => {
  cmd('retro signals', 'Recurring-failure signals with failure class, fix target and scope (project, or sir when the fix belongs in sir): retro signals [--since YYYY-MM-DD] [--all] (a signal the owner declined is left out until it grows; --all shows it; declined_hidden lists them)', (args, flags) => {
    out(retro.signals(cwdOf(flags), { from: flags.since || null, all: !!flags.all }));
  });
  cmd('retro record', 'Record retro decisions: retro record --json {items:[{id, class, scope: project|sir, count, decision: applied|declined|deferred, change}]} (kept in .sir/runs/retro/decisions.jsonl; scope sir items also go to .sir/runs/retro/for-sir.md)', (args, flags) => {
    const inp = readInput(flags) || {};
    if (!Array.isArray(inp.items)) throw new Error('--json {"items": [...]} required');
    out(retro.record(cwdOf(flags), { date: today(), items: inp.items }));
  });
};
