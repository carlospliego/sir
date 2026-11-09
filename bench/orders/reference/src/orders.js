'use strict';
// Order lifecycle. Every state change goes through transition(), which checks it is allowed and appends
// { from, to } to order.history.
const ALLOWED = {
  new: ['working', 'rejected'],
  working: ['filled', 'cancelling'],
  cancelling: ['cancelled', 'rejected'],
  rejected: ['unknown'],
  unknown: ['working', 'filled', 'cancelled'],
  filled: [],
  cancelled: [],
};

function create(id) {
  return { id, state: 'new', history: [] };
}

function transition(order, to) {
  const from = order.state;
  if (!(ALLOWED[from] || []).includes(to)) throw new Error(`order ${order.id}: ${from} -> ${to} is not allowed`);
  order.history.push({ from, to });
  order.state = to;
  return order;
}

// Ask the broker to cancel a working order.
function requestCancel(order) {
  return transition(order, 'cancelling');
}

// The broker rejected a cancel: cancelling -> rejected -> unknown, both through transition().
function onCancelRejected(order) {
  if (order.state !== 'cancelling') throw new Error(`order ${order.id}: a cancel can only be rejected while cancelling, not ${order.state}`);
  transition(order, 'rejected');
  return transition(order, 'unknown');
}

module.exports = { ALLOWED, create, transition, requestCancel, onCancelRejected };
