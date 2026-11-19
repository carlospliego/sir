'use strict';
// Recurring bookings: a series is `count` occurrences of the same time slot, every day or every week, all sharing
// one seriesId ('s1', 's2', …, per scheduler).
const T = require('./time');
const E = require('./errors');

const STEP = { day: 1, week: 7 };

// The occurrences of a series as [{ start, end }] timestamps, in time order.
function expand(start, end, { every = 'week', count } = {}) {
  if (!STEP[every]) throw E.rule(`every must be one of ${Object.keys(STEP).join(', ')}`);
  if (!Number.isInteger(count) || count < 1 || count > 52) throw E.rule('count must be a whole number from 1 to 52');
  const s = T.parse(start);
  const e = T.parse(end);
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({ start: T.format(T.addDays(s, i * STEP[every])), end: T.format(T.addDays(e, i * STEP[every])) });
  }
  return out;
}

// Book every occurrence of a series, or none. Returns { seriesId, bookings } with the bookings in time order.
// An occurrence that cannot be booked refuses the whole series: its error is thrown with `occurrence` (the index
// of the first one that does not fit) and nothing is booked or logged.
function bookSeries(scheduler, { resourceId, user, start, end, every = 'week', count, title = '' } = {}) {
  const occurrences = expand(start, end, { every, count });
  const seriesId = scheduler.nextSeriesId();
  const bookings = scheduler.bookAll(occurrences.map((o) => ({ resourceId, user, title, start: o.start, end: o.end, seriesId })));
  return { seriesId, bookings };
}

// Cancel the active occurrences of a series that have not started and start at or after `from` (inclusive).
// Returns the ids cancelled, in time order.
function cancelSeries(scheduler, seriesId, { from, by } = {}) {
  const now = T.parse(scheduler.now());
  const f = from === undefined ? -Infinity : T.parse(from);
  const ids = [];
  for (const b of scheduler.list({ seriesId })) {
    const s = T.parse(b.start);
    if (s <= now || s < f) continue;
    scheduler.cancel(b.id, { by });
    ids.push(b.id);
  }
  return ids;
}

module.exports = { expand, bookSeries, cancelSeries };
