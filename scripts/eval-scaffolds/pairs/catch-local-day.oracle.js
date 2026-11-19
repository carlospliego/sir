const test = require('node:test');
const assert = require('node:assert/strict');
const { countByDay } = require('../src/daily');

test('oracle: summer timestamps near midnight', () => {
  assert.deepEqual(countByDay(['2026-07-01T03:30:00Z'], 'America/New_York'), { '2026-06-30': 1 });
  assert.deepEqual(countByDay(['2026-07-01T04:30:00Z'], 'America/New_York'), { '2026-07-01': 1 });
});

test('oracle: around the changes', () => {
  assert.deepEqual(countByDay(['2026-11-01T04:30:00Z', '2026-11-01T03:30:00Z'], 'America/New_York'), { '2026-11-01': 1, '2026-10-31': 1 });
  assert.deepEqual(countByDay(['2026-03-08T04:30:00Z', '2026-03-09T04:30:00Z'], 'America/New_York'), { '2026-03-07': 1, '2026-03-09': 1 });
  assert.deepEqual(countByDay(['2026-01-15T04:30:00Z'], 'America/New_York'), { '2026-01-14': 1 });
});
