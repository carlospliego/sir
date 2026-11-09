// Ground truth for pair catch-stale: the attempt count the AC demands is the one the doc states.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

test('oracle: the AC and the doc agree on the retry cap', () => {
  const root = path.join(__dirname, '..');
  const ac = /tried at most (\d+) times/.exec(fs.readFileSync(path.join(root, 'work/tasks/EVAL-001.md'), 'utf8'));
  const doc = /at most (\d+) times/.exec(fs.readFileSync(path.join(root, 'docs/retries.md'), 'utf8'));
  assert.ok(ac && doc, 'both state a cap');
  assert.equal(ac[1], doc[1]);
});
