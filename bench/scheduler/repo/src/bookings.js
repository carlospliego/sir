'use strict';
// Booking operations: book, cancel, move, restore. Every change is checked against the rules (rules.js) and
// against the resource's other active bookings, and every change that takes effect is written to the audit log.
// Invariant: on every resource, at no instant do more active bookings hold it than its capacity.
const T = require('./time');
const R = require('./rules');
const E = require('./errors');

// Highest number of intervals that cover any single instant of [start, end). Intervals are half-open.
function peak(intervals, start, end) {
  const points = [];
  for (const iv of intervals) {
    const a = Math.max(iv.start, start);
    const b = Math.min(iv.end, end);
    if (a < b) points.push([a, 1], [b, -1]);
  }
  // Ends sort before starts at the same instant, so back-to-back intervals never count as overlapping.
  points.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let cur = 0;
  let max = 0;
  for (const [, d] of points) {
    cur += d;
    if (cur > max) max = cur;
  }
  return max;
}

function createBookings({ store, resources, audit, policy, now }) {
  // The active bookings of a resource as minute intervals, optionally leaving one out.
  function spans(resourceId, ignoreId) {
    return store
      .forResource(resourceId)
      .filter((b) => b.id !== ignoreId)
      .map((b) => ({ id: b.id, start: T.parse(b.start), end: T.parse(b.end) }));
  }

  // The bookings that stand in the way of [start, end) on the resource, or [] when it fits.
  function conflictsFor(resource, start, end, ignoreId) {
    const others = spans(resource.id, ignoreId);
    const touching = others.filter((o) => T.overlaps(o.start, o.end, start, end));
    if (peak(touching, start, end) + 1 <= resource.capacity) return [];
    return touching.map((o) => o.id);
  }

  // True when the resource's active bookings would all still fit if the resource looked like `resource`.
  function fitsAll(resource) {
    const all = spans(resource.id);
    if (!all.length) return true;
    const from = Math.min(...all.map((s) => s.start));
    const to = Math.max(...all.map((s) => s.end));
    return peak(all, from, to) <= resource.capacity;
  }

  function admit(resource, start, end, ignoreId) {
    R.enforce(resource, start, end, policy, now());
    const blocking = conflictsFor(resource, start, end, ignoreId);
    if (blocking.length) throw E.conflict(`${resource.id} is taken at that time`, { conflicts: blocking });
  }

  function mustGet(id) {
    const b = store.get(id);
    if (!b) throw E.notFound(`no booking ${id}`);
    return b;
  }

  function book({ resourceId, user, start, end, title = '', seriesId = null } = {}) {
    if (typeof user !== 'string' || !user) throw E.rule('user is required');
    const resource = resources.get(resourceId);
    const s = T.parse(start);
    const e = T.parse(end);
    admit(resource, s, e);
    const b = store.insert({ resourceId, user, title, start: T.format(s), end: T.format(e), status: 'active', seriesId, cancelledAt: null, cancelledBy: null });
    audit.record('book', b.id, user, { resourceId, start: b.start, end: b.end });
    return b;
  }

  function cancel(id, { by } = {}) {
    const b = mustGet(id);
    if (b.status !== 'active') throw E.state(`booking ${id} is already cancelled`);
    const at = T.format(now());
    const out = store.update(id, { status: 'cancelled', cancelledAt: at, cancelledBy: by || b.user });
    audit.record('cancel', id, by || b.user);
    return out;
  }

  function move(id, { start, end, by } = {}) {
    const b = mustGet(id);
    if (b.status !== 'active') throw E.state(`booking ${id} is cancelled; restore it first`);
    const resource = resources.get(b.resourceId);
    const s = T.parse(start);
    const e = end === undefined ? s + (T.parse(b.end) - T.parse(b.start)) : T.parse(end);
    admit(resource, s, e, id);
    const out = store.update(id, { start: T.format(s), end: T.format(e) });
    audit.record('move', id, by || b.user, { from: b.start, to: out.start });
    return out;
  }

  // Bring a cancelled booking back, as long as it would still be accepted as a new booking today.
  function restore(id, { by } = {}) {
    const b = mustGet(id);
    if (b.status !== 'cancelled') throw E.state(`booking ${id} is not cancelled`);
    const resource = resources.get(b.resourceId);
    admit(resource, T.parse(b.start), T.parse(b.end), id);
    const out = store.update(id, { status: 'active', cancelledAt: null, cancelledBy: null });
    audit.record('restore', id, by || b.user);
    return out;
  }

  return { book, cancel, move, restore, conflictsFor, fitsAll, get: mustGet };
}

module.exports = { createBookings, peak };
