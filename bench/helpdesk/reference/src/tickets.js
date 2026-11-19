'use strict';
// Tickets: creating, reading, listing, assigning and editing them. Stage changes go through status.js.
const S = require('./store');
const v = require('./validation');
const status = require('./status');
const notifications = require('./notifications');
const { iso } = require('./time');

// What callers see: a copy, with times as ISO strings.
function view(t) {
  return {
    id: t.id,
    title: t.title,
    kind: t.kind,
    priority: t.priority,
    requester: t.requester,
    assignee: t.assignee,
    stage: t.stage,
    reopenCount: t.reopenCount || 0,
    createdAt: iso(t.createdAt),
    updatedAt: iso(t.updatedAt),
  };
}

function create(store, { title, kind = 'incident', priority = 'normal', requester = null, assignee = null, by } = {}) {
  const clean = {
    title: v.checkTitle(title),
    kind: v.checkKind(kind),
    priority: v.checkPriority(priority),
    requester: v.checkRequester(requester),
  };
  if (assignee != null) v.checkAgent(assignee);
  const createdAt = S.now(store);
  const t = { id: `T-${S.nextId(store, 'ticket')}`, ...clean, assignee: null, stage: 'new', reopenCount: 0, createdAt, updatedAt: createdAt };
  S.addTicket(store, t);
  status.recordChange(store, t.id, 'new', { by: by || clean.requester || 'system' });
  if (assignee != null) assign(store, t.id, assignee, { by });
  return view(t);
}

function get(store, id) {
  return view(S.getTicket(store, id));
}

// Tickets in creation order. Filters: kind, stage, assignee (null for unassigned), open (true/false).
function list(store, { kind, stage, assignee, open } = {}) {
  return S.allTickets(store)
    .filter((t) => kind === undefined || t.kind === kind)
    .filter((t) => stage === undefined || t.stage === stage)
    .filter((t) => assignee === undefined || t.assignee === assignee)
    .filter((t) => open === undefined || v.isOpenStage(t.kind, t.stage) === open)
    .map(view);
}

// Give ticket `id` to `agent`. The agent's open count follows the ticket while it is open.
function assign(store, id, agent, { by = 'system' } = {}) {
  v.checkAgent(agent);
  const t = S.getTicket(store, id);
  if (t.assignee === agent) return view(t);
  if (v.isOpenStage(t.kind, t.stage)) {
    if (t.assignee) S.adjustOpenCount(store, t.assignee, -1);
    S.adjustOpenCount(store, agent, +1);
  }
  t.assignee = agent;
  t.updatedAt = S.now(store);
  notifications.assigned(store, view(t), { by });
  return view(t);
}

// Every open ticket of `from` goes to `to`, as assign() would move it. Returns the moved ids, in creation order.
function reassignAll(store, from, to, { by = 'system' } = {}) {
  v.checkAgent(from);
  v.checkAgent(to);
  if (from === to) return [];
  const moved = S.allTickets(store).filter((t) => t.assignee === from && v.isOpenStage(t.kind, t.stage)).map((t) => t.id);
  for (const id of moved) assign(store, id, to, { by });
  return moved;
}

// Back to work on a ticket that was done or closed. Its assignee hears about every reopen.
function reopen(store, id, { by = 'system' } = {}) {
  const t = S.getTicket(store, id);
  if (v.isOpenStage(t.kind, t.stage)) {
    throw new v.ValidationError('NOT_REOPENABLE', `${id} is ${t.stage}; only a done or closed ticket can be reopened`, { stage: t.stage });
  }
  status.recordChange(store, id, 'in_progress', { by });
  t.reopenCount = (t.reopenCount || 0) + 1;
  if (t.assignee) notifications.reopened(store, view(t), { by });
  return view(t);
}

function unassign(store, id) {
  const t = S.getTicket(store, id);
  if (!t.assignee) return view(t);
  if (v.isOpenStage(t.kind, t.stage)) S.adjustOpenCount(store, t.assignee, -1);
  t.assignee = null;
  t.updatedAt = S.now(store);
  return view(t);
}

// Edit the title or priority. Kind, stage and assignee have their own paths.
function update(store, id, fields = {}) {
  const t = S.getTicket(store, id);
  for (const k of Object.keys(fields)) {
    if (!['title', 'priority'].includes(k)) throw new v.ValidationError('NOT_EDITABLE', `${k} cannot be edited with update()`, { field: k });
  }
  const next = {};
  if (fields.title !== undefined) next.title = v.checkTitle(fields.title);
  if (fields.priority !== undefined) next.priority = v.checkPriority(fields.priority);
  Object.assign(t, next);
  t.updatedAt = S.now(store);
  return view(t);
}

module.exports = { view, create, get, list, assign, reassignAll, reopen, unassign, update };
