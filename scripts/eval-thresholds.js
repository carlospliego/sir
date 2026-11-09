#!/usr/bin/env node
'use strict';
// The catch suite's pass rule, computed rather than picked (GAPS.md G1, plan v4 Phase 0).
//
//   node scripts/eval-thresholds.js calibrate --results <aggregate.json>[,<more>...] [--write]
//   node scripts/eval-thresholds.js check --results <runs.json>[,<rerun.json>...] [--history .sir/runs/catch-history.jsonl] [--record]
//   node scripts/eval-thresholds.js report
//
// A run "succeeds" when every grader passes (score 1): a catch case caught its bug, a twin passed clean work.
// Each case's reliability is estimated conservatively from the baseline as (k+1)/(n+2), so 5/5 counts as 0.86.
// Unchanged sir must fail a gated PR less than 5% of the time, split three ways:
//   - per case (about 1% in total): 3 runs; at RERUN_AT successes or fewer, 3 more; fail when the total is at
//     or below the case's cut. Only cases estimated at MIN_GATING or better gate on their own.
//   - pooled (2.5%, split between catches and twins): misses across the PR's first-round runs, against the
//     Poisson-binomial tail of the baseline estimates.
//   - drift (1%, split the same way): pooled misses over this PR and the previous two gated PRs.
// The limit, stated: at 3 runs a small drop in one case (0.9 to 0.75) is not detectable; the gate catches a
// case collapsing and broad drops. Thresholds change only through a PR the owner reviews.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const THRESHOLDS = path.join(ROOT, 'evals', 'thresholds.json');
const RULE = { runs: 3, rerun_runs: 3, rerun_at: 1, min_gating: 0.8, alpha_case_total: 0.01, alpha_pooled: 0.025, alpha_drift: 0.01, drift_window: 3 };

const choose = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1); return r; };
const binom = (n, k, p) => choose(n, k) * p ** k * (1 - p) ** (n - k);
const estimate = (k, n) => (k + 1) / (n + 2);

// P(the per-case rule fails a case whose true success rate is p, at this cut).
function caseFailProb(p, cut, rule = RULE) {
  let f = 0;
  for (let a = 0; a <= rule.rerun_at; a++) for (let b = 0; b <= rule.rerun_runs; b++) if (a + b <= cut) f += binom(rule.runs, a, p) * binom(rule.rerun_runs, b, p);
  return f;
}

// The strictest cut whose false-fail probability stays within the budget, or null (the case does not gate alone).
function caseCut(p, budget, rule = RULE) {
  let best = null;
  for (let cut = 0; cut <= rule.rerun_at + rule.rerun_runs - 1; cut++) if (caseFailProb(p, cut, rule) <= budget) best = cut;
  return best;
}

// Distribution of the number of misses over independent runs with miss probabilities qs (Poisson-binomial).
function missDist(qs) {
  let d = [1];
  for (const q of qs) {
    const nd = new Array(d.length + 1).fill(0);
    for (let m = 0; m < d.length; m++) { nd[m] += d[m] * (1 - q); nd[m + 1] += d[m] * q; }
    d = nd;
  }
  return d;
}
// The smallest miss count m with P(misses >= m) <= alpha.
function missCut(qs, alpha) {
  const d = missDist(qs);
  let tail = 0;
  for (let m = d.length - 1; m >= 0; m--) { if (tail + d[m] > alpha) return m + 1; tail += d[m]; }
  return 0;
}

function caseGroup(name) {
  let prompt = '';
  try { prompt = fs.readFileSync(path.join(ROOT, 'evals', name, 'prompt.md'), 'utf8'); } catch { /* unknown case */ }
  const tags = (/^tags: \[(.*)\]$/m.exec(prompt) || [, ''])[1].split(',').map((t) => t.trim());
  return tags.includes('twin') ? 'twins' : 'catches';
}

// Per-case run outcomes from `scripts/e2e.js --json` files (an array of runs) or `claude plugin eval --json` files,
// in file order (first round first). A run the usage limit interrupted is not a result.
function loadRuns(files) {
  const by = {};
  const add = (name, ok) => (by[name] = by[name] || []).push(ok);
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (Array.isArray(j)) { for (const r of j) if (!r.interrupted && r.score != null) add(r.name, r.score === 1); continue; }
    for (const c of j.cases || []) for (const r of (c.arms && c.arms.with) || []) add(c.name, r.score === 1);
  }
  return by;
}

function calibrate(runs, rule = RULE, group = caseGroup) {
  const cases = {};
  for (const [name, rs] of Object.entries(runs)) {
    const k = rs.filter(Boolean).length;
    const p = estimate(k, rs.length);
    cases[name] = { group: group(name), n: rs.length, k, p: Math.round(p * 1000) / 1000, gating: p >= rule.min_gating };
  }
  const gating = Object.values(cases).filter((c) => c.gating).length;
  for (const c of Object.values(cases)) {
    c.cut = c.gating ? caseCut(c.p, rule.alpha_case_total / Math.max(gating, 1), rule) : null;
    if (c.cut === null) c.gating = false;
    c.false_fail = c.gating ? Number(caseFailProb(c.p, c.cut, rule).toPrecision(2)) : null;
    c.power_at_0_3 = c.gating ? Number(caseFailProb(0.3, c.cut, rule).toFixed(2)) : null;
  }
  return { rule, cases };
}

// Judge a PR's runs. `history` holds earlier gated PRs: [{ cases: { name: [bool, ...first round] } }].
function check(th, runs, history = []) {
  const failures = [];
  const rerun = [];
  const first = {};
  for (const [name, rs] of Object.entries(runs)) {
    const c = th.cases[name];
    if (!c) { failures.push(`${name}: not calibrated (run calibrate, through a PR the owner reviews)`); continue; }
    first[name] = rs.slice(0, th.rule.runs);
    const k1 = first[name].filter(Boolean).length;
    if (!c.gating) continue;
    if (k1 > th.rule.rerun_at) continue;
    if (rs.length < th.rule.runs + th.rule.rerun_runs) { rerun.push(name); continue; }
    const k = rs.slice(0, th.rule.runs + th.rule.rerun_runs).filter(Boolean).length;
    if (k <= c.cut) failures.push(`${name}: ${k}/${th.rule.runs + th.rule.rerun_runs} after a rerun (fails at ${c.cut} or fewer; baseline ${c.k}/${c.n})`);
  }
  const groups = ['catches', 'twins'];
  const pooled = {};
  for (const g of groups) {
    const names = Object.keys(first).filter((n) => th.cases[n] && th.cases[n].group === g);
    const qs = names.flatMap((n) => first[n].map(() => 1 - th.cases[n].p));
    const misses = names.reduce((a, n) => a + first[n].filter((x) => !x).length, 0);
    const cut = missCut(qs, th.rule.alpha_pooled / groups.length);
    pooled[g] = { runs: qs.length, misses, fails_at: cut };
    if (qs.length && misses >= cut) failures.push(`pooled ${g}: ${misses} misses in ${qs.length} runs (fails at ${cut})`);
    const window = [...history.slice(-(th.rule.drift_window - 1)).map((h) => h.cases), first];
    const dq = [];
    let dm = 0;
    for (const w of window) for (const [n, rs] of Object.entries(w)) if (th.cases[n] && th.cases[n].group === g) { for (const x of rs) { dq.push(1 - th.cases[n].p); if (!x) dm++; } }
    const dcut = missCut(dq, th.rule.alpha_drift / groups.length);
    pooled[g].drift = { prs: window.length, runs: dq.length, misses: dm, fails_at: dcut };
    if (window.length > 1 && dq.length && dm >= dcut) failures.push(`drift ${g}: ${dm} misses in ${dq.length} runs over the last ${window.length} gated PRs (fails at ${dcut})`);
  }
  return { ok: failures.length === 0 && rerun.length === 0, rerun, failures, pooled, first };
}

function flags(argv) {
  const f = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) f[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  return f;
}

function main(argv) {
  const [cmd, ...rest] = argv;
  const f = flags(rest);
  const files = String(f.results || '').split(',').filter(Boolean);
  if (cmd === 'calibrate') {
    const th = { updated: new Date().toISOString().slice(0, 10), note: 'Computed by scripts/eval-thresholds.js calibrate from the baseline runs; change only through a PR the owner reviews.', ...calibrate(loadRuns(files)) };
    if (f.write) fs.writeFileSync(THRESHOLDS, JSON.stringify(th, null, 2) + '\n');
    console.log(JSON.stringify(th, null, 2));
    return 0;
  }
  if (cmd === 'check') {
    const th = JSON.parse(fs.readFileSync(THRESHOLDS, 'utf8'));
    // Local, untracked state: recording into a tracked file would change the tree pr-check is stamping.
    const histFile = f.history || path.join(ROOT, '.sir', 'runs', 'catch-history.jsonl');
    let history = [];
    try { history = fs.readFileSync(histFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { /* none yet */ }
    const r = check(th, loadRuns(files), history);
    if (f.record && r.rerun.length === 0) fs.mkdirSync(path.dirname(histFile), { recursive: true });
    if (f.record && r.rerun.length === 0) fs.appendFileSync(histFile, JSON.stringify({ date: new Date().toISOString().slice(0, 10), ok: r.ok, cases: r.first }) + '\n');
    console.log(JSON.stringify({ ok: r.ok, rerun: r.rerun, failures: r.failures, pooled: r.pooled }, null, 2));
    return r.ok ? 0 : r.rerun.length && !r.failures.length ? 3 : 1;
  }
  if (cmd === 'report') {
    const th = JSON.parse(fs.readFileSync(THRESHOLDS, 'utf8'));
    for (const [n, c] of Object.entries(th.cases)) console.log(`${n.padEnd(40)} ${c.k}/${c.n} p=${c.p} ${c.gating ? `cut ${c.cut} false-fail ${c.false_fail} power@0.3 ${c.power_at_0_3}` : 'pooled only'}`);
    return 0;
  }
  console.error('usage: eval-thresholds.js calibrate|check|report --results <file>[,<file>]');
  return 2;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { loadRuns, binom, estimate, caseFailProb, caseCut, missDist, missCut, calibrate, check, RULE };
