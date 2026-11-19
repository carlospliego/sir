'use strict';
// The registry of bookable resources (rooms, desks, equipment). A resource is
//   { id, name, kind, capacity, opens, closes }
// capacity is how many bookings may hold it at the same instant (a room is 1; a hot-desk area might be 6).
// opens/closes are 'HH:MM' clock times, the same every day; closes may be '24:00'.
// The registry hands out copies, so callers can never change a resource behind its back.
const T = require('./time');
const { rule, notFound } = require('./errors');

const KINDS = ['room', 'desk', 'equipment'];
const FIELDS = ['name', 'kind', 'capacity', 'opens', 'closes'];

function normalize(spec, base = {}) {
  const r = { ...base };
  for (const f of FIELDS) if (spec[f] !== undefined) r[f] = spec[f];
  if (r.name === undefined) r.name = r.id;
  if (r.kind === undefined) r.kind = 'room';
  if (r.capacity === undefined) r.capacity = 1;
  if (r.opens === undefined) r.opens = '08:00';
  if (r.closes === undefined) r.closes = '18:00';
  validate(r);
  return r;
}

function validate(r) {
  if (typeof r.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(r.id)) throw rule(`resource id "${r.id}" must be lower-case letters, digits and dashes`);
  if (typeof r.name !== 'string' || !r.name.trim()) throw rule(`resource ${r.id}: name must be a non-empty string`);
  if (!KINDS.includes(r.kind)) throw rule(`resource ${r.id}: kind must be one of ${KINDS.join(', ')}`);
  if (!Number.isInteger(r.capacity) || r.capacity < 1) throw rule(`resource ${r.id}: capacity must be a whole number of at least 1`);
  const o = T.parseClock(r.opens);
  const c = T.parseClock(r.closes);
  if (o >= c) throw rule(`resource ${r.id}: opens (${r.opens}) must be before closes (${r.closes})`);
}

function createRegistry() {
  const items = new Map();

  function add(spec) {
    if (!spec || typeof spec !== 'object') throw rule('resource spec must be an object');
    if (items.has(spec.id)) throw rule(`resource ${spec.id} already exists`);
    const r = normalize(spec, { id: spec.id });
    items.set(r.id, r);
    return { ...r };
  }

  function get(id) {
    const r = items.get(id);
    if (!r) throw notFound(`no resource ${id}`);
    return { ...r };
  }

  const has = (id) => items.has(id);
  const list = () => [...items.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).map((r) => ({ ...r }));

  // What the resource would look like after the patch, without storing it. The id never changes.
  function preview(id, patch) {
    const cur = items.get(id);
    if (!cur) throw notFound(`no resource ${id}`);
    return normalize(patch || {}, cur);
  }

  function replace(r) {
    if (!items.has(r.id)) throw notFound(`no resource ${r.id}`);
    validate(r);
    items.set(r.id, { ...r });
    return { ...r };
  }

  // Opening window of a resource on the day that contains `min`, as minutes.
  function window(id, min) {
    const r = get(id);
    const d = T.dayStart(min);
    return { open: d + T.parseClock(r.opens), close: d + T.parseClock(r.closes) };
  }

  return { add, get, has, list, preview, replace, window };
}

module.exports = { createRegistry, KINDS };
