'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { tmpdir } = require('./helpers');
const rep = require('../scripts/eval-report');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'eval-report.js');

test('aggregate pass rate and mean score per case', () => {
  const a = rep.aggregate([{ name: 'x', score: 1, cost: 0.1 }, { name: 'x', score: 0.5, cost: 0.1 }, { name: 'y', score: 1, cost: 0 }]);
  assert.deepEqual(a.x, { runs: 2, pass_rate: 0.5, mean_score: 0.75, cost_usd: 0.2 });
  assert.equal(a.y.pass_rate, 1);
});

test('compare flags a synthetic regression, a missing case, new and improved cases', () => {
  const base = { a: { pass_rate: 1, mean_score: 1 }, b: { pass_rate: 1, mean_score: 1 }, c: { pass_rate: 0.5, mean_score: 0.8 }, gone: { pass_rate: 1, mean_score: 1 } };
  const now = { a: { pass_rate: 0.67, mean_score: 0.9, runs: 3 }, b: { pass_rate: 0.33, mean_score: 0.7, runs: 3 }, c: { pass_rate: 1, mean_score: 1, runs: 2 }, fresh: { pass_rate: 1, mean_score: 1, runs: 1 } };
  const cmp = rep.compare(now, base);
  const st = Object.fromEntries(cmp.rows.map((r) => [r.name, r.status]));
  assert.deepEqual(st, { a: 'ok', b: 'regressed', c: 'improved', fresh: 'new', gone: 'missing' });
  assert.deepEqual(cmp.regressed.sort(), ['b', 'gone']);
});

test('CLI: e2e and plugin-eval inputs; exit 1 on regression; --update-baseline writes the baseline', () => {
  const d = tmpdir();
  const runs = path.join(d, 'runs.json');
  const baseline = path.join(d, 'baseline.json');
  fs.writeFileSync(runs, JSON.stringify([{ name: 'k', run: 1, score: 1 }, { name: 'k', run: 2, score: 1 }]));
  let r = spawnSync(process.execPath, [SCRIPT, '--from-e2e', runs, '--baseline', baseline, '--history', 'none', '--update-baseline'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(fs.readFileSync(baseline, 'utf8')).cases.k.pass_rate, 1);
  fs.writeFileSync(runs, JSON.stringify([{ name: 'k', run: 1, score: 0.5 }, { name: 'k', run: 2, score: 0.5 }]));
  r = spawnSync(process.execPath, [SCRIPT, '--from-e2e', runs, '--baseline', baseline, '--history', 'none'], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /REGRESSION: k/);
  const pe = path.join(d, 'agg.json');
  fs.writeFileSync(pe, JSON.stringify({ cases: [{ name: 'k', arms: { with: [{ score: 1, costUsd: 0.2 }, { score: 1, costUsd: 0.2 }] } }] }));
  r = spawnSync(process.execPath, [SCRIPT, '--from-plugin-eval', pe, '--baseline', baseline, '--history', 'none'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
});

test("CLI: history is recorded next to the baseline in use (another plugin's evals/), not in the core's", () => {
  const d = tmpdir();
  const runs = path.join(d, 'runs.json');
  fs.mkdirSync(path.join(d, 'evals'));
  fs.writeFileSync(runs, JSON.stringify([{ name: 'k', run: 1, score: 1 }]));
  const core = path.join(__dirname, '..', 'evals', 'history.jsonl');
  const before = fs.readFileSync(core, 'utf8');
  const r = spawnSync(process.execPath, [SCRIPT, '--from-e2e', runs, '--baseline', path.join(d, 'evals', 'baseline.json')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.readFileSync(core, 'utf8'), before);
  assert.match(fs.readFileSync(path.join(d, 'evals', 'history.jsonl'), 'utf8'), /"k"/);
});
