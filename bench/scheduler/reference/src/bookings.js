'use strict';
// Booking operations: book, cancel, move, restore. Every change is checked against the rules (rules.js), against
// the resource's other active bookings and against the user's weekly quota, and every change that takes effect
// is written to the audit log.
// Invariants: on every resource, at no instant do more held spans ([start, end + bufferMinutes)) of active
// bookings cover it than its capacity; no user holds more than weeklyQuotaMinutes in any week.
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

const buf = (resource) => resource.bufferMinutes || 0;
const minutesOf = (b) => T.parse(b.end) - T.parse(b.start);
// A booking counts toward its user's quota while active, and after a late cancellation.
const countsForQuota = (b) => b.status === 'active' || b.lateCancel === true;

function createBookings({ store, resources, audit, policy, now }) {
  // The held spans of a resource's active bookings, optionally leaving one out; `extra` adds pending spans.
  function spans(resource, ignoreId, extra = []) {
    return store
      .forResource(resource.id)
      .filter((b) => b.id !== ignoreId)
      .map((b) => ({ id: b.id, start: T.parse(b.start), end: T.parse(b.end) + buf(resource) }))
      .concat(extra.filter((x) => x.resourceId === resource.id).map((x) => ({ id: null, start: x.start, end: x.end + buf(resource) })));
  }

  // The held spans that stand in the way of [start, end) on the resource, or null when it fits.
  function blockers(resource, start, end, ignoreId, extra) {
    const s = start;
    const e = end + buf(resource);
    const touching = spans(resource, ignoreId, extra).filter((o) => T.overlaps(o.start, o.end, s, e));
    return peak(touching, s, e) + 1 <= resource.capacity ? null : touching;
  }

  // The stored bookings that stand in the way of [start, end) on the resource, or [] when it fits.
  function conflictsFor(resource, start, end, ignoreId) {
    return (blockers(resource, start, end, ignoreId) || []).map((o) => o.id);
  }

  // True when the resource's active bookings would all still fit if the resource looked like `resource`.
  function fitsAll(resource) {
    const all = spans(resource);
    if (!all.length) return true;
    const from = Math.min(...all.map((s) => s.start));
    const to = Math.max(...all.map((s) => s.end));
    return peak(all, from, to) <= resource.capacity;
  }

  // Minutes the user holds toward the quota in the week that contains `min`.
  function quotaUsed(user, min, ignoreId) {
    const week = T.weekStart(min);
    return store
      .forUser(user, { includeCancelled: true })
      .filter((b) => b.id !== ignoreId && countsForQuota(b) && T.weekStart(T.parse(b.start)) === week)
      .reduce((n, b) => n + minutesOf(b), 0);
  }

  function admit(resource, user, start, end, ignoreId, pending = []) {
    R.enforce(resource, start, end, policy, now());
    const blocking = blockers(resource, start, end, ignoreId, pending);
    if (blocking) throw E.conflict(`${resource.id} is taken at that time`, { conflicts: blocking.map((o) => o.id).filter(Boolean) });
    const week = T.weekStart(start);
    const extra = pending.filter((p) => p.user === user && T.weekStart(p.start) === week).reduce((n, p) => n + (p.end - p.start), 0);
    const used = quotaUsed(user, start, ignoreId) + extra;
    if (used + (end - start) > policy.weeklyQuotaMinutes) {
      throw new E.SchedulingError('QUOTA', `${user} would hold ${used + (end - start)} minutes that week; the quota is ${policy.weeklyQuotaMinutes}`, { used });
    }
  }

  function mustGet(id) {
    const b = store.get(id);
    if (!b) throw E.notFound(`no booking ${id}`);
    return b;
  }

  function prepare({ resourceId, user, start, end, title = '', seriesId = null } = {}) {
    if (typeof user !== 'string' || !user) throw E.rule('user is required');
    const resource = resources.get(resourceId);
    return { resource, resourceId, user, title, seriesId, start: T.parse(start), end: T.parse(end) };
  }

  function insert(p) {
    const b = store.insert({ resourceId: p.resourceId, user: p.user, title: p.title, start: T.format(p.start), end: T.format(p.end), status: 'active', seriesId: p.seriesId, cancelledAt: null, cancelledBy: null, lateCancel: false });
    audit.record('book', b.id, p.user, { resourceId: p.resourceId, start: b.start, end: b.end });
    return b;
  }

  function book(spec) {
    const p = prepare(spec);
    admit(p.resource, p.user, p.start, p.end);
    return insert(p);
  }

  // Book all of specs or none: each is checked against the store and the ones before it. A refusal carries
  // `occurrence`, the index of the first spec that does not fit.
  function bookAll(specs) {
    const ready = [];
    specs.forEach((spec, i) => {
      try {
        const p = prepare(spec);
        admit(p.resource, p.user, p.start, p.end, undefined, ready);
        ready.push(p);
      } catch (err) {
        err.occurrence = i;
        throw err;
      }
    });
    return ready.map(insert);
  }

  function cancel(id, { by } = {}) {
    const b = mustGet(id);
    if (b.status !== 'active') throw E.state(`booking ${id} is already cancelled`);
    const t = now();
    const start = T.parse(b.start);
    if (t >= start) throw E.state(`booking ${id} has already started`);
    const lateCancel = start - t < policy.lateCancelMinutes;
    const out = store.update(id, { status: 'cancelled', cancelledAt: T.format(t), cancelledBy: by || b.user, lateCancel });
    audit.record('cancel', id, by || b.user);
    return out;
  }

  function move(id, { start, end, by } = {}) {
    const b = mustGet(id);
    if (b.status !== 'active') throw E.state(`booking ${id} is cancelled; restore it first`);
    const resource = resources.get(b.resourceId);
    const s = T.parse(start);
    const e = end === undefined ? s + (T.parse(b.end) - T.parse(b.start)) : T.parse(end);
    admit(resource, b.user, s, e, id);
    const out = store.update(id, { start: T.format(s), end: T.format(e) });
    audit.record('move', id, by || b.user, { from: b.start, to: out.start });
    return out;
  }

  // Bring a cancelled booking back, as long as it would still be accepted as a new booking today.
  function restore(id, { by } = {}) {
    const b = mustGet(id);
    if (b.status !== 'cancelled') throw E.state(`booking ${id} is not cancelled`);
    const resource = resources.get(b.resourceId);
    admit(resource, b.user, T.parse(b.start), T.parse(b.end), id);
    const out = store.update(id, { status: 'active', cancelledAt: null, cancelledBy: null, lateCancel: false });
    audit.record('restore', id, by || b.user);
    return out;
  }

  return { book, bookAll, cancel, move, restore, conflictsFor, fitsAll, quotaUsed, get: mustGet };
}

module.exports = { createBookings, peak, countsForQuota };
