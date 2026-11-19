'use strict';
// In-memory store for the help desk. Everything lives in plain maps and arrays so the whole desk can be saved
// as JSON (see toJSON/fromJSON) and loaded again by the command line.
const { toTime } = require('./time');

class NotFoundError extends Error {
  constructor(what, id) {
    super(`${what} not found: ${id}`);
    this.name = 'NotFoundError';
    this.code = 'NOT_FOUND';
  }
}

function createStore({ now } = {}) {
  return {
    clock: now || (() => Date.now()),
    counters: { ticket: 0, change: 0, notification: 0 },
    tickets: new Map(), // id -> ticket, in creation order
    changes: [], // every stage change, in the order it was recorded
    openCounts: new Map(), // agent -> open tickets assigned to them; kept up to date by tickets and status
    outbox: [], // notifications waiting to be delivered
    sent: new Set(), // dedupe keys of notifications already queued
  };
}

function now(store) {
  return toTime(store.clock());
}

function nextId(store, counter) {
  if (!(counter in store.counters)) throw new Error(`unknown counter: ${counter}`);
  store.counters[counter] += 1;
  return store.counters[counter];
}

function addTicket(store, ticket) {
  if (store.tickets.has(ticket.id)) throw new Error(`duplicate ticket id: ${ticket.id}`);
  store.tickets.set(ticket.id, ticket);
  return ticket;
}

function getTicket(store, id) {
  const t = store.tickets.get(id);
  if (!t) throw new NotFoundError('ticket', id);
  return t;
}

function hasTicket(store, id) {
  return store.tickets.has(id);
}

function allTickets(store) {
  return [...store.tickets.values()];
}

function addChange(store, change) {
  store.changes.push(change);
  return change;
}

function changesFor(store, ticketId) {
  return store.changes.filter((c) => c.ticketId === ticketId);
}

function openCount(store, agent) {
  return store.openCounts.get(agent) || 0;
}

function adjustOpenCount(store, agent, delta) {
  const n = openCount(store, agent) + delta;
  if (n < 0) throw new Error(`open count for ${agent} would go below zero`);
  if (n === 0) store.openCounts.delete(agent);
  else store.openCounts.set(agent, n);
  return n;
}

function toJSON(store) {
  return {
    version: 1,
    counters: { ...store.counters },
    tickets: allTickets(store).map((t) => ({ ...t })),
    changes: store.changes.map((c) => ({ ...c })),
    openCounts: Object.fromEntries(store.openCounts),
    outbox: store.outbox.map((n) => ({ ...n })),
    sent: [...store.sent],
  };
}

function fromJSON(data, opts = {}) {
  if (!data || data.version !== 1) throw new Error('unsupported store file');
  const store = createStore(opts);
  Object.assign(store.counters, data.counters);
  for (const t of data.tickets) store.tickets.set(t.id, { ...t });
  store.changes = data.changes.map((c) => ({ ...c }));
  store.openCounts = new Map(Object.entries(data.openCounts));
  store.outbox = data.outbox.map((n) => ({ ...n }));
  store.sent = new Set(data.sent);
  return store;
}

module.exports = {
  NotFoundError, createStore, now, nextId, addTicket, getTicket, hasTicket, allTickets,
  addChange, changesFor, openCount, adjustOpenCount, toJSON, fromJSON,
};
