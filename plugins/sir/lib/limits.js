'use strict';
// The account's usage limit, read from headless session output: whether a session hit it, and when
// it resets. Used by `sir loop run` (continue a kit loop through limits) and the e2e runner.

// The account's usage limit (not the case's own budget): the run is interrupted, not failed.
const LIMIT = /hit your (session|usage|weekly|daily)? ?limit|usage limit (reached|exceeded)|rate.?limit(ed)? .*resets?|limit · resets/i;

const results = (stdout) => String(stdout || '').split('\n').filter((l) => l.includes('"result"'))
  .map((l) => { try { return JSON.parse(l); } catch { return null; } })
  .filter((x) => x && x.type === 'result');

// A headless session re-invoked by background agents reports several results; the limit can land on
// any of them (the later ones are then empty), so any one counts.
function usageLimited(stdout, stderr) {
  const rs = results(stdout);
  return rs.some((x) => LIMIT.test(String(x.result || ''))) || LIMIT.test(String(stderr || '')) || (!rs.length && LIMIT.test(String(stdout || '')));
}

// When a usage limit resets, from its message ("resets 4:40pm (America/Denver)", "resets Oct 21, 5am
// (America/Denver)"): the next such wall-clock instant in that zone (the local zone if none), or null.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function zoneParts(t, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { y: +p.year, mo: +p.month - 1, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
}
function inZone(tz, y, mo, d, h, mi) {
  const guess = Date.UTC(y, mo, d, h, mi);
  const z = zoneParts(guess, tz);
  const offset = Date.UTC(z.y, z.mo, z.d, z.h, z.mi, z.s) - guess;
  return guess - offset;
}
function resetAt(message, now = Date.now()) {
  const m = /resets\s+(?:([A-Za-z]{3})[a-z]*\s+(\d{1,2}),?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?:\s*\(([^)]+)\))?/i.exec(String(message || ''));
  if (!m) return null;
  const tz = m[6] || Intl.DateTimeFormat().resolvedOptions().timeZone;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { return null; }
  const h = (+m[3] % 12) + (m[5].toLowerCase() === 'pm' ? 12 : 0);
  const mi = +(m[4] || 0);
  const today = zoneParts(now, tz);
  if (m[1]) {
    const mo = MONTHS.indexOf(m[1].toLowerCase());
    if (mo < 0) return null;
    let t = inZone(tz, today.y, mo, +m[2], h, mi);
    if (t <= now) t = inZone(tz, today.y + 1, mo, +m[2], h, mi);
    return new Date(t);
  }
  let t = inZone(tz, today.y, today.mo, today.d, h, mi);
  if (t <= now) t = inZone(tz, today.y, today.mo, today.d + 1, h, mi);
  return new Date(t);
}

module.exports = { LIMIT, results, usageLimited, resetAt };
