'use strict';
const work = require('../../lib/work');
const trace = require('../../lib/trace');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('trace summary', 'Spans, tool calls, failures, subagents and tokens: trace summary [--task ID] [--session S]', (args, flags) => {
    out(trace.summary(work.context(cwdOf(flags)), { taskId: flags.task || null, session: flags.session || null }));
  });
  cmd('trace tail', 'Last N spans: trace tail [--n 20]', (args, flags) => {
    const rows = trace.read(work.context(cwdOf(flags)));
    out(rows.slice(-(parseInt(flags.n || '20', 10))));
  });
};
