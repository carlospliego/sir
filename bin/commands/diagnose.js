'use strict';
const work = require('../../lib/work');
const diagnose = require('../../lib/diagnose');

module.exports = ({ cmd, out, cwdOf }) => {
  const fail = (reason) => { out({ ok: false, reason }); return 1; };
  cmd('diagnose', 'Where a task\'s cost, time and friction went: diagnose <TASK-ID> | diagnose --recent [N]', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    if (flags.recent !== undefined) { out({ tasks: diagnose.recent(ctx, parseInt(flags.recent === true ? '10' : flags.recent, 10) || 10) }); return 0; }
    if (!args[0]) return fail('usage: sir diagnose <TASK-ID> | sir diagnose --recent [N]');
    const d = diagnose.task(ctx, args[0]);
    if (!d) return fail(`no trace or receipt for ${args[0]}`);
    out(d);
    return 0;
  });
};
