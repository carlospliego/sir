'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { STEPS, LIVE_CASES, liveArgs } = require('../scripts/pr-check');

// There is no CI (removed 2026-11-08; the owner keeps checks local): pr-check is the only gate before a PR,
// so it runs every check itself.
test('pr-check: runs lint, the tests, plugin validation and the eval scaffold check, and its live cases exist', () => {
  for (const want of ['run lint', 'test', 'run validate', 'build-eval-scaffolds']) {
    assert.ok(STEPS.some(([, c, a]) => `${c} ${a.join(' ')}`.includes(want)), `pr-check runs ${want}`);
  }
  for (const c of LIVE_CASES) assert.ok(fs.existsSync(path.join(__dirname, '..', 'evals-live', c, 'prompt.md')), c);
});

test('no CI workflow: checks run locally through pr-check', () => {
  const dir = path.join(__dirname, '..', '.github', 'workflows');
  assert.deepEqual(fs.existsSync(dir) ? fs.readdirSync(dir) : [], []);
});

test('pr-check: runs hands-off-auto and hands-off-build, in parallel', () => {
  assert.deepEqual([...LIVE_CASES].sort(), ['hands-off-auto', 'hands-off-build']);
  const a = liveArgs();
  for (const c of LIVE_CASES) assert.ok(a.includes(c), c);
  assert.equal(a[a.indexOf('--parallel') + 1], String(LIVE_CASES.length), 'one runner per live case');
});
