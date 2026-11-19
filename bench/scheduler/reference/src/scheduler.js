'use strict';
// The scheduler: one object that wires the registry, the store, the rules, the bookings and the audit log
// together. Callers (and availability.js, reports.js, recurrence.js) go through it.
//
//   const s = createScheduler({ now: () => '2031-03-01T08:00', policy: { maxMinutes: 120 } });
//   s.addResource({ id: 'room-a', capacity: 1, opens: '08:00', closes: '18:00' });
//   const b = s.book({ resourceId: 'room-a', user: 'kim', start: '2031-03-03T09:00', end: '2031-03-03T10:00' });
//
// now() returns the current time as a timestamp string (or minutes); it is read on every call, so a test can
// move the clock.
const T = require('./time');
const R = require('./rules');
const E = require('./errors');
const { createRegistry } = require('./resources');
const { createStore } = require('./store');
const { createAudit } = require('./audit');
const { createBookings } = require('./bookings');

function systemNow() {
  return Math.floor(Date.now() / 60000);
}

function createScheduler({ now = systemNow, policy = {} } = {}) {
  const clock = () => T.parse(now());
  const pol = R.withDefaults(policy);
  const resources = createRegistry();
  const store = createStore();
  const audit = createAudit(clock);
  const bookings = createBookings({ store, resources, audit, policy: pol, now: clock });
  let series = 1;

  function addResource(spec, { by } = {}) {
    const r = resources.add(spec);
    audit.record('resource', null, by, { op: 'add', resourceId: r.id });
    return r;
  }

  // Change a resource. A change that would leave its active bookings over capacity is refused with CONFLICT and
  // changes nothing.
  function updateResource(id, patch, { by } = {}) {
    const next = resources.preview(id, patch);
    if (!bookings.fitsAll(next)) throw E.conflict(`${id}: its current bookings would not fit after that change`);
    const r = resources.replace(next);
    audit.record('resource', null, by, { op: 'update', resourceId: id, patch: { ...patch } });
    return r;
  }

  function list({ resourceId, user, seriesId, includeCancelled = false } = {}) {
    const opts = { includeCancelled };
    let rows;
    if (resourceId !== undefined) rows = store.forResource(resourceId, opts);
    else if (user !== undefined) rows = store.forUser(user, opts);
    else if (seriesId !== undefined) rows = store.forSeries(seriesId, opts);
    else rows = store.all(opts);
    return rows.filter((b) => (user === undefined || b.user === user) && (seriesId === undefined || b.seriesId === seriesId));
  }

  return {
    policy: pol,
    now: () => T.format(clock()),
    audit,
    addResource,
    updateResource,
    resource: (id) => resources.get(id),
    resources: () => resources.list(),
    book: (spec) => bookings.book(spec),
    bookAll: (specs) => bookings.bookAll(specs),
    quotaUsed: (user, at) => bookings.quotaUsed(user, T.parse(at)),
    cancel: (id, opts) => bookings.cancel(id, opts),
    move: (id, spec) => bookings.move(id, spec),
    restore: (id, opts) => bookings.restore(id, opts),
    get: (id) => bookings.get(id),
    list,
    nextSeriesId: () => `s${series++}`,
  };
}

module.exports = { createScheduler };
