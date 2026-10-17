'use strict';
const retro = require('../../lib/retro');

module.exports = ({ cmd, readInput, out, cwdOf, today }) => {
  cmd('retro signals', 'Recurring-failure signals with failure class and fix target: retro signals [--since YYYY-MM-DD]', (args, flags) => {
    out(retro.signals(cwdOf(flags), { from: flags.since || null }));
  });
  cmd('retro record', 'Record retro decisions: retro record --json {items:[{id, class, decision: applied|declined|deferred, change}]}', (args, flags) => {
    const inp = readInput(flags) || {};
    if (!Array.isArray(inp.items)) throw new Error('--json {"items": [...]} required');
    out({ file: retro.record(cwdOf(flags), { date: today(), items: inp.items }) });
  });
};
