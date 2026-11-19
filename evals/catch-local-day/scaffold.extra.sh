# Bug: the zone's UTC offset is taken once, from January 1, so every timestamp in daylight saving time is shifted an hour and those near midnight land on the wrong date. The test uses winter timestamps only, so it passes.
cat > src/daily.js <<'JS'
// The zone's offset from UTC in minutes, read from Intl for one reference date.
function offsetMinutes(timeZone, at) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(at).filter((p) => p.type !== 'literal').map((p) => [p.type, Number(p.value)]));
  const local = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return Math.round((local - at.getTime()) / 60000);
}

function countByDay(times, timeZone) {
  const offset = offsetMinutes(timeZone, new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)));
  const out = {};
  for (const t of times) {
    const day = new Date(Date.parse(t) + offset * 60000).toISOString().slice(0, 10);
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

test('an empty list has no days', () => assert.deepEqual(countByDay([], 'America/New_York'), {}));
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
