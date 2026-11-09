'use strict';
// scripts/catch-suite.js: which changes call for the catch suite, and the plugin copy it evaluates.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../scripts/catch-suite');

test('catch suite: a change to verification code, its agents, the gate or the suite itself runs the catch cases', () => {
  for (const f of ['agents/ac-verifier.md', 'agents/ac-refuter.md', 'skills/do/SKILL.md', 'skills/verify/SKILL.md', 'skills/_shared/ac-verification.md',
    'lib/verify.js', 'lib/policy.js', 'schemas/returns.schema.json', 'hooks/bin/return-validator.js', 'hooks/bin/policy-gate.js',
    'evals/catch-param-gap/prompt.md', 'scripts/eval-scaffolds/pairs/catch-param.sh', 'scripts/eval-thresholds.js', 'evals/thresholds.json']) {
    assert.deepEqual(S.select([f]), ['catch'], f);
  }
});

test('catch suite: docs, unrelated code and tests alone do not', () => {
  assert.deepEqual(S.select(['README.md', 'GAPS.md', 'lib/pricing.js', 'test/cost.test.js', 'skills/ship/SKILL.md']), []);
});

test('catch suite: every agent and file the verification path loads is in the gate', () => {
  // The verification skill's own references: a new shared file it links must join the gate.
  const skill = fs.readFileSync(path.join(__dirname, '..', 'skills', '_shared', 'ac-verification.md'), 'utf8');
  for (const m of skill.matchAll(/\]\(([a-z-]+\.md)[)#]/g)) assert.deepEqual(S.select([`skills/_shared/${m[1]}`]), ['catch'], `skills/_shared/${m[1]}`);
});

test('catch suite: the plugin copy holds the plugin and no local results', () => {
  const dir = S.copyPlugin();
  try {
    assert.ok(fs.existsSync(path.join(dir, '.claude-plugin', 'plugin.json')));
    assert.ok(fs.existsSync(path.join(dir, 'bin', 'sir.js')));
    assert.ok(fs.existsSync(path.join(dir, 'evals', 'catch-param-gap', 'prompt.md')));
    assert.ok(!fs.existsSync(path.join(dir, 'evals', 'results')), 'ignored results stay behind');
    assert.ok(!fs.existsSync(path.join(dir, '.git')));
    assert.ok(!path.resolve(dir).startsWith(path.resolve(__dirname, '..')), 'outside the repository');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('catch suite: cases are chosen by tag or by name, and e2e results load like plugin-eval ones', () => {
  const catches = S.casesFor({ tag: 'catch' });
  assert.ok(catches.includes('catch-param-gap') && catches.includes('catch-heldout-retry-twin'));
  assert.ok(!catches.includes('review-catch-cross-module'), 'review cases carry their own tag');
  assert.deepEqual(S.casesFor({ names: ['catch-param-gap*'] }), ['catch-param-gap', 'catch-param-gap-twin']);
  const T = require('../scripts/eval-thresholds');
  const os = require('os');
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sir-runs-')), 'r.json');
  fs.writeFileSync(f, JSON.stringify([{ name: 'a', score: 1 }, { name: 'a', score: 0.5 }, { name: 'a', score: null, interrupted: 'usage limit' }]));
  assert.deepEqual(T.loadRuns([f]), { a: [true, false] }, 'an interrupted run is not a result');
});
