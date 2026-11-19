'use strict';
// The catch suite's pass rule (scripts/eval-thresholds.js): the false-fail budget for unchanged sir, the
// power against a collapsed case, and the rerun, pooled and drift checks.
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../scripts/eval-thresholds');

const group = (n) => (n.endsWith('-twin') ? 'twins' : 'catches');
const runs = (k, n) => Array.from({ length: n }, (_, i) => i < k);

test('thresholds: the conservative estimate counts 5/5 as 0.86, not 1', () => {
  assert.equal(Math.round(T.estimate(5, 5) * 100) / 100, 0.86);
});

test('thresholds: the v3 rule project A flagged really fails sound cases too often, and the computed rule does not', () => {
  // v3: 3/3 passes; 2/3 needs 5/6 after a rerun; 1/3 or worse fails.
  const v3 = (p) => T.binom(3, 2, p) * (1 - p ** 3) + T.binom(3, 0, p) + T.binom(3, 1, p);
  assert.ok(v3(0.9) > 0.09 && v3(0.8) > 0.28, 'the flaw project A found');
  const cut = T.caseCut(0.86, 0.01 / 10);
  assert.notEqual(cut, null);
  assert.ok(T.caseFailProb(0.86, cut) <= 0.001);
});

test('thresholds: the per-case budget stays within 1% across all gating cases, and a collapsed case is caught', () => {
  const baseline = {};
  for (let i = 0; i < 9; i++) { baseline[`c${i}`] = runs(5, 5); baseline[`c${i}-twin`] = runs(5, 5); }
  const th = T.calibrate(baseline, T.RULE, group);
  const gating = Object.values(th.cases).filter((c) => c.gating);
  assert.equal(gating.length, 18);
  const total = 1 - gating.reduce((a, c) => a * (1 - T.caseFailProb(c.p, c.cut)), 1);
  assert.ok(total <= 0.01, `per-case false-fail ${total}`);
  // The documented power with a 5-run baseline (evals/README.md): a case collapsing to 10% is caught 89% of the time.
  assert.ok(T.caseFailProb(0.1, gating[0].cut) >= 0.88, 'a case that collapses to 10% is caught');
});

test('thresholds: a case below the reliability floor gates only through the pooled and drift checks', () => {
  const th = T.calibrate({ weak: runs(3, 5), strong: runs(5, 5) }, T.RULE, group);
  assert.equal(th.cases.weak.gating, false);
  assert.equal(th.cases.weak.cut, null);
  assert.equal(th.cases.strong.gating, true);
});

test('thresholds: the pooled cut keeps the false-fail rate at or under alpha', () => {
  const qs = Array(30).fill(0.1);
  const m = T.missCut(qs, 0.0125);
  const d = T.missDist(qs);
  assert.ok(d.slice(m).reduce((a, b) => a + b, 0) <= 0.0125);
  assert.ok(d.slice(m - 1).reduce((a, b) => a + b, 0) > 0.0125, 'and is the smallest such cut');
});

test('thresholds: check passes clean runs, asks for a rerun at 1/3, then judges six runs', () => {
  const th = T.calibrate({ a: runs(5, 5), 'a-twin': runs(5, 5) }, T.RULE, group);
  assert.equal(T.check(th, { a: runs(3, 3), 'a-twin': runs(3, 3) }).ok, true);
  const r = T.check(th, { a: [false, false, true], 'a-twin': runs(3, 3) });
  assert.deepEqual(r.rerun, ['a']);
  assert.equal(r.ok, false);
  const healed = T.check(th, { a: [false, false, true, true, true, true], 'a-twin': runs(3, 3) });
  assert.deepEqual(healed.rerun, []);
  const dead = T.check(th, { a: [false, false, false, false, false, false], 'a-twin': runs(3, 3) });
  assert.ok(dead.failures.some((f) => /^a: 0\/6/.test(f)), JSON.stringify(dead.failures));
});

test('thresholds: a broad drop fails the pooled check even when no case collapses', () => {
  const base = {};
  const pr = {};
  for (let i = 0; i < 10; i++) { base[`c${i}`] = runs(5, 5); pr[`c${i}`] = [true, true, false]; }
  const th = T.calibrate(base, T.RULE, group);
  const r = T.check(th, pr);
  assert.ok(r.failures.some((f) => /^pooled catches/.test(f)), JSON.stringify(r.failures));
});

test('thresholds: drift counts misses over the last gated PRs', () => {
  const base = {};
  for (let i = 0; i < 6; i++) base[`c${i}`] = runs(5, 5);
  const th = T.calibrate(base, T.RULE, group);
  // A sustained drop to about 67% (6 misses in 18 runs per PR): under the single-PR pooled cut, over the drift cut in three PRs.
  const pr = Object.fromEntries(Object.keys(base).map((n) => [n, [true, false, true]]));
  assert.equal(T.check(th, pr).ok, true, 'one PR with six misses passes alone');
  const history = [{ cases: pr }, { cases: pr }];
  const r = T.check(th, pr, history);
  assert.ok(r.failures.some((f) => /^drift catches/.test(f)), JSON.stringify(r));
});

test('thresholds: an uncalibrated case fails the check', () => {
  const th = T.calibrate({ a: runs(5, 5) }, T.RULE, group);
  assert.ok(T.check(th, { b: runs(3, 3) }).failures.some((f) => /not calibrated/.test(f)));
});
