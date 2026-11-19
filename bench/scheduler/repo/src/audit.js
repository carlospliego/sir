'use strict';
// Append-only audit log. Each entry is { seq, at, action, bookingId, by, detail }; seq counts from 1.
// Only changes that took effect are logged: a refused request leaves no entry.
const T = require('./time');

const ACTIONS = ['book', 'cancel', 'move', 'restore', 'resource'];

function createAudit(now) {
  const entries = [];

  function record(action, bookingId, by, detail = {}) {
    if (!ACTIONS.includes(action)) throw new Error(`unknown audit action ${action}`);
    const e = { seq: entries.length + 1, at: T.format(now()), action, bookingId, by: by || null, detail: { ...detail } };
    entries.push(e);
    return { ...e, detail: { ...e.detail } };
  }

  const list = () => entries.map((e) => ({ ...e, detail: { ...e.detail } }));
  const forBooking = (id) => list().filter((e) => e.bookingId === id);
  const size = () => entries.length;

  return { record, list, forBooking, size };
}

module.exports = { createAudit, ACTIONS };
