'use strict';
const work = require('../../lib/work');

// Rough context budget for executing a task in one session (heuristic; recorded so actuals can be compared).
module.exports = ({ cmd, readInput, out, cwdOf }) => {
  cmd('estimate', 'Estimate tokens for a task: estimate <ID> [--json {files: N, explore: bool}]', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const t = work.load(ctx, args[0]);
    if (!t.parsed) throw new Error(`no contract for ${args[0]}`);
    const inp = readInput(flags) || {};
    const steps = (t.parsed.plan || '').split('\n').filter((l) => /^\s*(\d+[.)]|[-*])\s+/.test(l)).length || 1;
    const files = inp.files != null ? inp.files : Math.max(1, (t.parsed.inputs || '').split(/[\s,]+/).filter((w) => /[/.]\w/.test(w)).length);
    const acs = t.parsed.acceptance_criteria.length;
    const estimate = 8000 + 3000 * steps + 2000 * files + 500 * acs + (inp.explore ? 15000 : 0);
    const window = ctx.config.context.window_tokens || 200000;
    const ratio = estimate / window;
    work.setRunState(ctx, args[0], { estimate_tokens: estimate });
    out({ id: args[0], steps, files, acs, estimate_tokens: estimate, window_tokens: window, fraction_of_window: Math.round(ratio * 100) / 100, recommend_split: ratio > 0.6 });
  });
};
