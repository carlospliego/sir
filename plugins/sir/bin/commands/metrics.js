'use strict';
const fs = require('fs');
const path = require('path');
const metrics = require('../../lib/metrics');
const work = require('../../lib/work');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('metrics', 'Impact metrics with speed/quality pairs: metrics [--days 90] [--md] (also writes .sir/runs/metrics.md)', (args, flags) => {
    const cwd = cwdOf(flags);
    const r = metrics.compute(cwd, { days: parseInt(flags.days || '90', 10) });
    const md = metrics.markdown(r);
    const ctx = work.context(cwd);
    fs.mkdirSync(ctx.runs, { recursive: true });
    fs.writeFileSync(path.join(ctx.runs, 'metrics.md'), md + '\n');
    out(flags.md ? md : { window_days: r.window_days, metrics: r.metrics, pairs: r.pairs });
  });
};
