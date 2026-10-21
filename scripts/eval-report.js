#!/usr/bin/env node
'use strict';
// Aggregate eval runs, compare with the committed baseline, record history, flag regressions.
//
//   node scripts/eval-report.js --from-e2e results.json [--baseline evals/baseline.json]
//   node scripts/eval-report.js --from-plugin-eval <aggregate-result.json>
//   ... [--update-baseline] [--history evals/history.jsonl] [--md report.md]
//
// Regression (exit 1): a case's pass rate drops by more than --tolerance (default 0.34, i.e. one
// failing run in three) or its mean score drops by more than --score-tolerance (default 0.15),
// or a baseline case is missing from the results.
const fs = require('fs');
const path = require('path');

function parseArgs(argv) {
  const f = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) f[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  return f;
}

// Normalize runs from either runner into [{name, score}].
function loadRuns(flags) {
  if (flags['from-e2e']) // Runs interrupted by the usage limit are not results (continue them, then report).
  return JSON.parse(fs.readFileSync(flags['from-e2e'], 'utf8')).filter((r) => !r.interrupted).map((r) => ({ name: r.name, score: r.score || 0, cost: r.cost_usd || 0 }));
  if (flags['from-plugin-eval']) {
    const j = JSON.parse(fs.readFileSync(flags['from-plugin-eval'], 'utf8'));
    return j.cases.flatMap((c) => (c.arms.with || []).map((r) => ({ name: c.name, score: r.score || 0, cost: r.costUsd || 0 })));
  }
  throw new Error('pass --from-e2e <file> or --from-plugin-eval <file>');
}

function aggregate(runs) {
  const by = {};
  for (const r of runs) (by[r.name] = by[r.name] || []).push(r);
  const out = {};
  for (const [name, rs] of Object.entries(by)) {
    out[name] = {
      runs: rs.length,
      pass_rate: Math.round((rs.filter((r) => r.score === 1).length / rs.length) * 100) / 100,
      mean_score: Math.round((rs.reduce((a, r) => a + r.score, 0) / rs.length) * 100) / 100,
      cost_usd: Math.round(rs.reduce((a, r) => a + r.cost, 0) * 100) / 100,
    };
  }
  return out;
}

function compare(agg, baseline, { tolerance = 0.34, scoreTolerance = 0.15 } = {}) {
  const rows = [];
  for (const name of [...new Set([...Object.keys(baseline), ...Object.keys(agg)])].sort()) {
    const b = baseline[name];
    const a = agg[name];
    let status = 'ok';
    if (!a) status = 'missing';
    else if (!b) status = 'new';
    else if (b.pass_rate - a.pass_rate > tolerance + 1e-9 || b.mean_score - a.mean_score > scoreTolerance + 1e-9) status = 'regressed';
    else if (a.pass_rate > b.pass_rate || a.mean_score > b.mean_score) status = 'improved';
    rows.push({ name, status, baseline: b || null, current: a || null });
  }
  return { rows, regressed: rows.filter((r) => r.status === 'regressed' || r.status === 'missing').map((r) => r.name) };
}

function markdown(cmp, agg) {
  const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);
  const L = ['# Eval report', '', '| Case | Status | Pass rate (base → now) | Mean score (base → now) | Runs | Cost |', '|---|---|---|---|---|---|'];
  for (const r of cmp.rows) {
    const icon = { ok: '✅', improved: '⬆️', regressed: '❌', missing: '❌', new: '🆕' }[r.status];
    L.push(`| ${r.name} | ${icon} ${r.status} | ${pct(r.baseline && r.baseline.pass_rate)} → ${pct(r.current && r.current.pass_rate)} | ${r.baseline ? r.baseline.mean_score : '—'} → ${r.current ? r.current.mean_score : '—'} | ${r.current ? r.current.runs : 0} | $${r.current ? r.current.cost_usd : 0} |`);
  }
  const total = Object.values(agg).reduce((a, x) => a + x.cost_usd, 0);
  L.push('', `**${cmp.regressed.length ? `REGRESSION: ${cmp.regressed.join(', ')}` : 'No regressions.'}** Total cost $${total.toFixed(2)}.`);
  return L.join('\n');
}

function main() {
  const flags = parseArgs(process.argv.slice(2));
  const root = path.join(__dirname, '..');
  const baselinePath = flags.baseline || path.join(root, 'evals', 'baseline.json');
  const agg = aggregate(loadRuns(flags));
  const baseline = fs.existsSync(baselinePath) ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')).cases : {};
  const cmp = compare(agg, baseline, { tolerance: flags.tolerance ? parseFloat(flags.tolerance) : undefined, scoreTolerance: flags['score-tolerance'] ? parseFloat(flags['score-tolerance']) : undefined });
  const md = markdown(cmp, agg);
  console.log(md);
  if (flags.md) fs.writeFileSync(flags.md, md + '\n');
  // History sits next to the baseline in use, so another plugin's runs stay in its own evals/.
  const historyPath = flags.history || path.join(path.dirname(baselinePath), 'history.jsonl');
  if (flags.history !== 'none') fs.appendFileSync(historyPath, JSON.stringify({ at: new Date().toISOString(), cases: agg, regressed: cmp.regressed }) + '\n');
  if (flags['update-baseline']) {
    fs.writeFileSync(baselinePath, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), note: 'Pass rate and mean score per case; regenerate with scripts/eval-report.js --update-baseline', cases: agg }, null, 2) + '\n');
    console.log(`\nbaseline written: ${path.relative(process.cwd(), baselinePath)}`);
    return 0;
  }
  return cmp.regressed.length ? 1 : 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { aggregate, compare, markdown, loadRuns };
