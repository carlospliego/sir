'use strict';
// Booking rules: what a single booking must look like on its own, before the resource's other bookings are
// considered. check() lists every violation; enforce() throws a RULE error carrying them.
const T = require('./time');
const { rule } = require('./errors');

const DEFAULT_POLICY = Object.freeze({
  slotMinutes: 15, // start and end fall on a multiple of this, counted from midnight
  maxMinutes: 240, // longest single booking
  horizonDays: 90, // how far ahead a booking may start
  weeklyQuotaMinutes: 600, // most minutes one user may hold in bookings that start in one week
  lateCancelMinutes: 120, // a cancellation less than this long before start is late
});

function withDefaults(policy = {}) {
  const p = { ...DEFAULT_POLICY, ...policy };
  for (const k of Object.keys(DEFAULT_POLICY)) {
    if (!Number.isInteger(p[k]) || p[k] <= 0) throw rule(`policy.${k} must be a positive whole number`);
  }
  return p;
}

// resource: a registry resource; start/end: minutes; now: minutes.
function check(resource, start, end, policy, now) {
  const out = [];
  const add = (code, message) => out.push({ code, message });
  if (!(end > start)) {
    add('bad-range', 'end must be after start');
    return out;
  }
  if (start % policy.slotMinutes || end % policy.slotMinutes) add('misaligned', `start and end must fall on a ${policy.slotMinutes}-minute boundary`);
  if (end - start > policy.maxMinutes) add('too-long', `a booking may last at most ${policy.maxMinutes} minutes`);
  const day = T.dayStart(start);
  const open = day + T.parseClock(resource.opens);
  const close = day + T.parseClock(resource.closes);
  // A booking may end exactly at closing time.
  if (start < open || end > close) add('outside-hours', `${resource.id} is open ${resource.opens}-${resource.closes}`);
  if (start < now) add('in-past', 'a booking may not start in the past');
  if (start > now + policy.horizonDays * T.DAY) add('too-far', `a booking may start at most ${policy.horizonDays} days ahead`);
  return out;
}

function enforce(resource, start, end, policy, now) {
  const violations = check(resource, start, end, policy, now);
  if (violations.length) throw rule(violations.map((v) => v.message).join('; '), { violations: violations.map((v) => v.code) });
}

module.exports = { DEFAULT_POLICY, withDefaults, check, enforce };
