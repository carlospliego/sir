'use strict';
// Notifications to agents. They queue in the store's outbox until deliver() hands them to a sender (the
// command line prints them; a mail sender could be plugged in instead).
const S = require('./store');
const { iso } = require('./time');

const TYPES = ['assigned', 'reopened'];

// Each call is one event and queues one notification. Callers decide what counts as an event (assigning a
// ticket to the agent it already has is not one); `dedupeKey`, when given, sends a notification only once.
function notify(store, { type, ticketId, to, by = 'system', text = '', dedupeKey }) {
  if (!TYPES.includes(type)) throw new Error(`unknown notification type: ${type}`);
  if (!to) return null;
  if (dedupeKey !== undefined) {
    if (store.sent.has(dedupeKey)) return null;
    store.sent.add(dedupeKey);
  }
  const n = { id: `N-${S.nextId(store, 'notification')}`, type, ticketId, to, by, text, at: iso(S.now(store)) };
  store.outbox.push(n);
  return { ...n };
}

function assigned(store, ticket, { by = 'system' } = {}) {
  return notify(store, {
    type: 'assigned',
    ticketId: ticket.id,
    to: ticket.assignee,
    by,
    text: `${ticket.id} "${ticket.title}" was assigned to you`,
  });
}

function reopened(store, ticket, { by = 'system' } = {}) {
  return notify(store, {
    type: 'reopened',
    ticketId: ticket.id,
    to: ticket.assignee,
    by,
    text: `${ticket.id} "${ticket.title}" was reopened`,
  });
}

// Queued notifications, oldest first; `to` keeps one agent's.
function pending(store, { to } = {}) {
  return store.outbox.filter((n) => !to || n.to === to).map((n) => ({ ...n }));
}

// Hand every queued notification to `send` and empty the outbox. Returns how many were sent.
function deliver(store, send) {
  const batch = store.outbox.splice(0);
  for (const n of batch) send({ ...n });
  return batch.length;
}

module.exports = { TYPES, notify, assigned, reopened, pending, deliver };
