'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { STEPS, LIVE_CASES, liveArgs } = require('../scripts/pr-check');

test('pr-check: covers what CI runs, and its live cases exist', () => {
  const ci = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ci.yml'), 'utf8');
  for (const want of ['npm run lint', 'npm test', 'npm run validate', 'build-eval-scaffolds']) {
    assert.ok(ci.includes(want), `ci.yml runs ${want}`);
    assert.ok(STEPS.some(([, c, a]) => `${c} ${a.join(' ')}`.includes(want.replace('npm ', '').replace('run ', ''))), `pr-check runs ${want}`);
  }
  for (const c of LIVE_CASES) assert.ok(fs.existsSync(path.join(__dirname, '..', 'evals-live', c, 'prompt.md')), c);
});

test('pr-check: runs hands-off-auto and hands-off-build, in parallel', () => {
  assert.deepEqual([...LIVE_CASES].sort(), ['hands-off-auto', 'hands-off-build']);
  const a = liveArgs();
  for (const c of LIVE_CASES) assert.ok(a.includes(c), c);
  assert.equal(a[a.indexOf('--parallel') + 1], String(LIVE_CASES.length), 'one runner per live case');
});
