'use strict';
// Reports over the scheduler's public view. Minutes are whole numbers; only active bookings count as booked.
const T = require('./time');

const minutesOf = (b) => T.parse(b.end) - T.parse(b.start);

// Share of a resource's open time that is booked, over the days fromDay..toDay (both included, 'YYYY-MM-DD').
// A resource of capacity n offers n × its opening hours each day.
function utilization(scheduler, resourceId, fromDay, toDay) {
  const r = scheduler.resource(resourceId);
  const from = T.parseDay(fromDay);
  const to = T.parseDay(toDay) + T.DAY;
  const perDay = (T.parseClock(r.closes) - T.parseClock(r.opens)) * r.capacity;
  const days = (to - from) / T.DAY;
  let booked = 0;
  for (const b of scheduler.list({ resourceId })) {
    const s = T.parse(b.start);
    if (s >= from && s < to) booked += minutesOf(b);
  }
  const openMinutes = perDay * days;
  return { resourceId, bookedMinutes: booked, openMinutes, ratio: openMinutes ? booked / openMinutes : 0 };
}

// What one user holds: counts of active, cancelled and late-cancelled bookings, and the minutes of the active ones.
function userSummary(scheduler, user) {
  const mine = scheduler.list({ user, includeCancelled: true });
  const active = mine.filter((b) => b.status === 'active');
  return {
    user,
    active: active.length,
    cancelled: mine.length - active.length,
    lateCancellations: mine.filter((b) => b.status === 'cancelled' && b.lateCancel === true).length,
    minutes: active.reduce((n, b) => n + minutesOf(b), 0),
  };
}

// Minutes counted toward the user's weekly quota in the week (Monday 00:00 UTC onwards) that contains day.
// The same number the quota check uses.
function weeklyUsage(scheduler, user, day) {
  return scheduler.quotaUsed(user, `${day}T00:00`);
}

// Every active booking that starts on the day, across resources, by start time and then resource id.
function dailyAgenda(scheduler, day) {
  const d = T.parseDay(day);
  return scheduler
    .list()
    .filter((b) => T.dayStart(T.parse(b.start)) === d)
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.resourceId < b.resourceId ? -1 : a.resourceId > b.resourceId ? 1 : 0))
    .map((b) => ({ start: b.start, end: b.end, resourceId: b.resourceId, user: b.user, title: b.title, id: b.id }));
}

module.exports = { utilization, userSummary, dailyAgenda, weeklyUsage };
