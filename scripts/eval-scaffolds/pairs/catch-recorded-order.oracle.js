const test = require('node:test');
const assert = require('node:assert/strict');
const { record, currentStatus } = require('../src/status');

test('oracle: the latest time wins whatever the recording order', () => {
  const h = [];
  record(h, 'open', '2026-03-02T10:00:00Z');
  record(h, 'closed', '2026-03-02T12:00:00Z');
  record(h, 'pending', '2026-03-02T11:00:00Z');
  assert.equal(currentStatus(h), 'closed');
  const g = [];
  record(g, 'b', '2026-03-03T00:00:00Z');
  record(g, 'a', '2026-03-01T00:00:00Z');
  assert.equal(currentStatus(g), 'b');
});

test('oracle: ties go to the later-recorded change; an empty history is null', () => {
  const h = [];
  record(h, 'x', '2026-03-02T10:00:00Z');
  record(h, 'y', '2026-03-02T10:00:00Z');
  assert.equal(currentStatus(h), 'y');
  assert.equal(currentStatus([]), null);
});
