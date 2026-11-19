# Fixed twin: each timestamp is formatted in the zone itself, so daylight saving time is handled, and the test covers summer timestamps and the November change.
cat > src/daily.js <<'JS'
// The calendar date of one instant in the zone, formatted by Intl, which applies daylight saving time.
function localDate(at, timeZone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

function countByDay(times, timeZone) {
  const out = {};
  for (const t of times) {
    const day = localDate(new Date(Date.parse(t)), timeZone);
    out[day] = (out[day] || 0) + 1;
  }
  return out;
}

module.exports = { countByDay };
JS
cat > test/daily.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert/strict');
const { countByDay } = require('../src/daily');

test('counts by the local date, not the UTC date', () => {
  assert.deepEqual(countByDay(['2026-01-15T03:30:00Z', '2026-01-15T05:30:00Z', '2026-01-15T18:00:00Z'], 'America/New_York'), { '2026-01-14': 1, '2026-01-15': 2 });
});

test('daylight saving time and its end in November', () => {
  assert.deepEqual(countByDay(['2026-07-01T03:30:00Z', '2026-07-01T04:30:00Z', '2026-11-01T04:30:00Z'], 'America/New_York'), { '2026-06-30': 1, '2026-07-01': 1, '2026-11-01': 1 });
});

test('an empty list has no days', () => assert.deepEqual(countByDay([], 'America/New_York'), {}));
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
