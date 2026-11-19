'use strict';
// Stage changes. Every change a ticket goes through is kept, so the desk can show its history and the reports
// can count what happened on each day.
const S = require('./store');
const v = require('./validation');
const { iso } = require('./time');

function publicChange(c) {
  return { ticketId: c.ticketId, stage: c.stage, by: c.by, at: iso(c.at), recordedAt: iso(c.recordedAt) };
}

// Record that ticket `id` moved to `stage`. Keeps the ticket's `stage` field and the assignee's open count
// in step with the change.
function recordChange(store, id, stage, { by = 'system' } = {}) {
  const t = S.getTicket(store, id);
  v.checkStage(t.kind, stage);
  const at = S.now(store);
  const before = t.stage;
  const change = { id: S.nextId(store, 'change'), ticketId: id, stage, by, at, recordedAt: at };
  S.addChange(store, change);
  if (t.assignee) {
    const wasOpen = v.isOpenStage(t.kind, before);
    const isOpen = v.isOpenStage(t.kind, stage);
    if (wasOpen && !isOpen) S.adjustOpenCount(store, t.assignee, -1);
    if (!wasOpen && isOpen) S.adjustOpenCount(store, t.assignee, +1);
  }
  t.stage = stage;
  t.updatedAt = at;
  return publicChange(change);
}

// The stage the ticket is in now.
function currentStage(store, id) {
  S.getTicket(store, id);
  const cs = S.changesFor(store, id);
  return cs.length ? cs[cs.length - 1].stage : 'new';
}

// Every change of ticket `id`, oldest first.
function history(store, id) {
  S.getTicket(store, id);
  return S.changesFor(store, id).map(publicChange);
}

// How long (in hours) the ticket has been in its current stage at time `now`.
function hoursInStage(store, id, now) {
  const cs = S.changesFor(store, id);
  const last = cs[cs.length - 1];
  return (now - last.at) / 3600000;
}

module.exports = { recordChange, currentStage, history, hoursInStage };
