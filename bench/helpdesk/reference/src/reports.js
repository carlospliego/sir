'use strict';
// Reports for the desk lead: what came in and got resolved each day, who holds how much open work, and the
// open backlog by stage.
const S = require('./store');
const v = require('./validation');
const { zonedDate } = require('./time');

// One row per calendar date with any activity, oldest first: { date: 'YYYY-MM-DD', opened, resolved }.
// `opened` counts tickets created that day; `resolved` counts changes into the kind's done stage that day.
// Dates are calendar dates in IANA zone `timeZone`; an unknown zone throws a RangeError.
function dailyReport(store, { timeZone = 'UTC' } = {}) {
  zonedDate(0, timeZone);
  const rows = new Map();
  const row = (date) => {
    if (!rows.has(date)) rows.set(date, { date, opened: 0, resolved: 0 });
    return rows.get(date);
  };
  for (const t of S.allTickets(store)) row(zonedDate(t.createdAt, timeZone)).opened += 1;
  for (const c of store.changes) {
    const t = S.getTicket(store, c.ticketId);
    if (c.stage === v.doneStage(t.kind)) row(zonedDate(c.at, timeZone)).resolved += 1;
  }
  return [...rows.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// { agent: number of open tickets assigned to them }, agents in name order, agents with none left out.
function openByAssignee(store) {
  const out = {};
  for (const agent of [...store.openCounts.keys()].sort()) {
    const n = S.openCount(store, agent);
    if (n > 0) out[agent] = n;
  }
  return out;
}

// Open tickets per stage, in workflow order of first appearance across kinds.
function backlog(store) {
  const order = [];
  for (const k of v.kinds()) for (const s of v.stagesFor(k)) if (!order.includes(s)) order.push(s);
  const counts = {};
  for (const t of S.allTickets(store)) {
    if (!v.isOpenStage(t.kind, t.stage)) continue;
    counts[t.stage] = (counts[t.stage] || 0) + 1;
  }
  const out = {};
  for (const s of order) if (counts[s]) out[s] = counts[s];
  return out;
}

function totals(store) {
  const all = S.allTickets(store);
  const open = all.filter((t) => v.isOpenStage(t.kind, t.stage)).length;
  const unassigned = all.filter((t) => v.isOpenStage(t.kind, t.stage) && !t.assignee).length;
  return { tickets: all.length, open, closed: all.length - open, unassigned };
}

module.exports = { dailyReport, openByAssignee, backlog, totals };
