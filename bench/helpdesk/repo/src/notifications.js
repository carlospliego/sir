'use strict';
// Notifications to agents. They queue in the store's outbox until deliver() hands them to a sender (the
// command line prints them; a mail sender could be plugged in instead).
const S = require('./store');
const { iso } = require('./time');

const TYPES = ['assigned'];

function notify(store, { type, ticketId, to, by = 'system', text = '' }) {
  if (!TYPES.includes(type)) throw new Error(`unknown notification type: ${type}`);
  if (!to) return null;
  // One notification per ticket: saving the same ticket again must not spam the agent.
  const key = ticketId;
  if (store.sent.has(key)) return null;
  store.sent.add(key);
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

module.exports = { TYPES, notify, assigned, pending, deliver };
