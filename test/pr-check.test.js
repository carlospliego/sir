'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { STEPS, LIVE_CASES } = require('../scripts/pr-check');

test('pr-check: covers what CI runs, and its live cases exist', () => {
  const ci = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ci.yml'), 'utf8');
  for (const want of ['npm run lint', 'npm test', 'npm run validate', 'build-eval-scaffolds']) {
    assert.ok(ci.includes(want), `ci.yml runs ${want}`);
    assert.ok(STEPS.some(([, c, a]) => `${c} ${a.join(' ')}`.includes(want.replace('npm ', '').replace('run ', ''))), `pr-check runs ${want}`);
  }
  for (const c of LIVE_CASES) assert.ok(fs.existsSync(path.join(__dirname, '..', 'evals-live', c, 'prompt.md')), c);
});
