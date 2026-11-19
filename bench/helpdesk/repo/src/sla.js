'use strict';
// Response targets. An open ticket is overdue once it has been open longer than its priority allows.
const S = require('./store');
const v = require('./validation');
const { hoursBetween } = require('./time');

const TARGET_HOURS = { urgent: 1, high: 4, normal: 24, low: 72 };

function targetHours(priority) {
  v.checkPriority(priority);
  return TARGET_HOURS[priority];
}

// Open tickets past their target at `now` (default: the store's clock), most overdue first:
// [{ id, priority, assignee, hoursOver }], hoursOver rounded to one decimal.
function overdue(store, { now } = {}) {
  const at = now === undefined ? S.now(store) : now;
  const out = [];
  for (const t of S.allTickets(store)) {
    if (!v.isOpenStage(t.kind, t.stage)) continue;
    const over = hoursBetween(t.createdAt, at) - targetHours(t.priority);
    if (over > 0) out.push({ id: t.id, priority: t.priority, assignee: t.assignee, hoursOver: Math.round(over * 10) / 10 });
  }
  return out.sort((a, b) => b.hoursOver - a.hoursOver || (a.id < b.id ? -1 : 1));
}

module.exports = { TARGET_HOURS, targetHours, overdue };
