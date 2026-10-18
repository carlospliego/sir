#!/usr/bin/env node
'use strict';
// Measure real hook latency (process spawn included) for the dispatcher, per event.
//   node scripts/bench-hooks.js [--runs 30] [--cwd DIR] [--max-pre 60] [--max-post 50]
const path = require('path');
const { spawnSync } = require('child_process');

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const runs = parseInt(flag('runs', '30'), 10);
const cwd = path.resolve(flag('cwd', path.join(__dirname, '..')));
const HOOK = path.join(__dirname, '..', 'hooks', 'bin', 'sir-hook.js');

const cases = {
  'pre-tool (Bash compound)': ['pre-tool', { tool_name: 'Bash', tool_input: { command: 'npm test && git status && git diff --stat' } }],
  'pre-tool (Edit)': ['pre-tool', { tool_name: 'Edit', tool_input: { file_path: path.join(cwd, 'src/a.js') } }],
  'post-tool': ['post-tool', { tool_name: 'Bash', tool_input: { command: 'ls' }, tool_response: {}, duration_ms: 3 }],
};

function pct(xs, p) { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; }

const report = {};
for (const [name, [ev, input]] of Object.entries(cases)) {
  const times = [];
  for (let i = 0; i < runs; i++) {
    const t = process.hrtime.bigint();
    spawnSync(process.execPath, [HOOK, ev], { input: JSON.stringify({ ...input, cwd, session_id: 'bench', hook_event_name: ev }), encoding: 'utf8' });
    times.push(Number(process.hrtime.bigint() - t) / 1e6);
  }
  report[name] = { p50: +pct(times, 50).toFixed(1), p95: +pct(times, 95).toFixed(1) };
}
const base = [];
for (let i = 0; i < runs; i++) { const t = process.hrtime.bigint(); spawnSync(process.execPath, ['-e', '0']); base.push(Number(process.hrtime.bigint() - t) / 1e6); }
report['node -e 0 (floor)'] = { p50: +pct(base, 50).toFixed(1), p95: +pct(base, 95).toFixed(1) };
console.log(JSON.stringify(report, null, 2));
const maxPre = parseFloat(flag('max-pre', 'Infinity'));
const maxPost = parseFloat(flag('max-post', 'Infinity'));
const pre = Math.max(report['pre-tool (Bash compound)'].p95, report['pre-tool (Edit)'].p95);
const post = report['post-tool'].p95;
if (pre > maxPre || post > maxPost) { console.error(`over budget: pre p95 ${pre} (max ${maxPre}), post p95 ${post} (max ${maxPost})`); process.exit(1); }
