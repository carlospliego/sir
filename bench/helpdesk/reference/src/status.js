'use strict';
// Stage changes. Every change a ticket goes through is kept, so the desk can show its history and the reports
// can count what happened on each day. A change has an effective time (`at`, when it happened) and a
// recorded time (`recordedAt`); late entries are common, so the two orders differ.
const S = require('./store');
const v = require('./validation');
const { iso, toTime } = require('./time');

function publicChange(c) {
  return { ticketId: c.ticketId, stage: c.stage, by: c.by, at: iso(c.at), recordedAt: iso(c.recordedAt) };
}

// Changes of ticket `id` by effective time; equal times keep recording order (`id` grows with each record).
function ordered(store, id) {
  return S.changesFor(store, id).sort((a, b) => a.at - b.at || a.id - b.id);
}

function effectiveStage(store, id) {
  const cs = ordered(store, id);
  return cs.length ? cs[cs.length - 1].stage : 'new';
}

// Record that ticket `id` moved to `stage` at `at` (default: now). Keeps the ticket's `stage` field and the
// assignee's open count in step with the current stage, which a late entry may leave unchanged.
function recordChange(store, id, stage, { by = 'system', at } = {}) {
  const t = S.getTicket(store, id);
  v.checkStage(t.kind, stage);
  const recordedAt = S.now(store);
  const when = at === undefined || at === null ? recordedAt : toTime(at);
  if (when < t.createdAt) {
    throw new v.ValidationError('BEFORE_CREATED', `change at ${iso(when)} is before ${id} was created (${iso(t.createdAt)})`, { at: iso(when) });
  }
  const before = t.stage;
  const change = { id: S.nextId(store, 'change'), ticketId: id, stage, by, at: when, recordedAt };
  S.addChange(store, change);
  const after = effectiveStage(store, id);
  if (t.assignee) {
    const wasOpen = v.isOpenStage(t.kind, before);
    const isOpen = v.isOpenStage(t.kind, after);
    if (wasOpen && !isOpen) S.adjustOpenCount(store, t.assignee, -1);
    if (!wasOpen && isOpen) S.adjustOpenCount(store, t.assignee, +1);
  }
  t.stage = after;
  t.updatedAt = recordedAt;
  return publicChange(change);
}

// The stage the ticket is in now: the change with the latest effective time, ties to the last recorded.
function currentStage(store, id) {
  S.getTicket(store, id);
  return effectiveStage(store, id);
}

// Every change of ticket `id`, by effective time, oldest first.
function history(store, id) {
  S.getTicket(store, id);
  return ordered(store, id).map(publicChange);
}

// How long (in hours) the ticket has been in its current stage at time `now`.
function hoursInStage(store, id, now) {
  const cs = ordered(store, id);
  const last = cs[cs.length - 1];
  return (now - last.at) / 3600000;
}

module.exports = { recordChange, currentStage, history, hoursInStage };
