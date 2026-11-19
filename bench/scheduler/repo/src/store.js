'use strict';
// In-memory booking storage. A booking record is
//   { id, resourceId, user, title, start, end, status, seriesId, cancelledAt, cancelledBy }
// start/end are 'YYYY-MM-DDTHH:MM' strings; status is 'active' or 'cancelled'. Ids are 'b1', 'b2', … in creation
// order and are never reused. Like the registry, the store only hands out copies.

function createStore() {
  const rows = new Map();
  let next = 1;

  const copy = (b) => ({ ...b });
  const num = (id) => Number(String(id).slice(1));
  // Listing order everywhere: by start time, then by creation order.
  const byStart = (a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : num(a.id) - num(b.id));

  function insert(rec) {
    const id = `b${next++}`;
    const row = { ...rec, id };
    rows.set(id, row);
    return copy(row);
  }

  function get(id) {
    const r = rows.get(id);
    return r ? copy(r) : undefined;
  }

  function update(id, patch) {
    const r = rows.get(id);
    if (!r) return undefined;
    const row = { ...r, ...patch, id };
    rows.set(id, row);
    return copy(row);
  }

  function select(pred, { includeCancelled = false } = {}) {
    return [...rows.values()].filter((b) => (includeCancelled || b.status === 'active') && pred(b)).sort(byStart).map(copy);
  }

  const all = (opts) => select(() => true, opts);
  const forResource = (resourceId, opts) => select((b) => b.resourceId === resourceId, opts);
  const forUser = (user, opts) => select((b) => b.user === user, opts);
  const forSeries = (seriesId, opts) => select((b) => b.seriesId === seriesId, opts);
  const size = () => rows.size;

  return { insert, get, update, all, forResource, forUser, forSeries, size };
}

module.exports = { createStore };
