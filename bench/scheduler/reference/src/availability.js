'use strict';
// Availability: where a resource still has room. These read the scheduler's public view (resource(), list()),
// so they see exactly what a caller sees.
const T = require('./time');

// Held spans of the active bookings of a resource: each runs from its start to its end plus the buffer.
function occupied(scheduler, resourceId, buffer) {
  return scheduler.list({ resourceId }).map((b) => ({ start: T.parse(b.start), end: T.parse(b.end) + buffer }));
}

// Maximal spans inside [from, to) where fewer than `capacity` of the intervals are held at every instant.
function freeSpans(intervals, capacity, from, to) {
  const cuts = new Set([from, to]);
  for (const iv of intervals) {
    if (iv.start > from && iv.start < to) cuts.add(iv.start);
    if (iv.end > from && iv.end < to) cuts.add(iv.end);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i];
    const b = points[i + 1];
    const held = intervals.filter((iv) => iv.start <= a && iv.end >= b).length;
    if (held >= capacity) continue;
    const last = out[out.length - 1];
    if (last && last.end === a) last.end = b;
    else out.push({ start: a, end: b });
  }
  return out;
}

// The free slots of a resource on a day ('YYYY-MM-DD'), within opening hours, as [{ start, end }] timestamps in
// time order: where a new booking would fit as far as other bookings go. A slot starts when the previous
// booking's buffer ends and ends bufferMinutes before the next booking starts; one that runs to closing time is
// not shortened (a buffer may run past closing). Slots shorter than minMinutes are left out.
function freeSlots(scheduler, resourceId, day, { minMinutes = 15 } = {}) {
  const r = scheduler.resource(resourceId);
  const d = T.parseDay(day);
  const open = d + T.parseClock(r.opens);
  const close = d + T.parseClock(r.closes);
  const b = r.bufferMinutes || 0;
  // Look buffer minutes past closing: a booking that ends at closing time needs its buffer free there.
  return freeSpans(occupied(scheduler, resourceId, b), r.capacity, open, close + b)
    .map((s) => ({ start: s.start, end: s.end - b }))
    .filter((s) => s.end - s.start >= minMinutes && s.end > s.start)
    .map((s) => ({ start: T.format(s.start), end: T.format(s.end) }));
}

// The earliest booking of `minutes` that fits on the resource, starting at or after `from` (a timestamp) on a
// slot boundary, looking ahead at most policy.horizonDays days. Returns { start, end } or null.
function nextFree(scheduler, resourceId, from, minutes) {
  const step = scheduler.policy.slotMinutes;
  const f = T.parse(from);
  const first = Math.ceil(f / step) * step;
  for (let i = 0; i <= scheduler.policy.horizonDays; i++) {
    const day = T.formatDay(T.addDays(f, i));
    for (const s of freeSlots(scheduler, resourceId, day, { minMinutes: minutes })) {
      const a = Math.max(T.parse(s.start), first);
      const start = Math.ceil(a / step) * step;
      if (start + minutes <= T.parse(s.end)) return { start: T.format(start), end: T.format(start + minutes) };
    }
  }
  return null;
}

module.exports = { freeSlots, nextFree, freeSpans };
