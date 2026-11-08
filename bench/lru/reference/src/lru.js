'use strict';
class LRUCache {
  constructor(capacity, { ttlMs, now = Date.now } = {}) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError('capacity must be a positive integer');
    if (ttlMs !== undefined && (typeof ttlMs !== 'number' || !(ttlMs > 0))) throw new RangeError('ttlMs must be a positive number');
    this.capacity = capacity;
    this.ttlMs = ttlMs;
    this.now = now;
    this.map = new Map();
  }
  purge() {
    if (this.ttlMs === undefined) return;
    const t = this.now();
    for (const [k, e] of this.map) if (t - e.at >= this.ttlMs) this.map.delete(k);
  }
  set(key, value) {
    this.purge();
    this.map.delete(key);
    this.map.set(key, { value, at: this.now() });
    while (this.map.size > this.capacity) this.map.delete(this.map.keys().next().value);
    return this;
  }
  get(key) {
    this.purge();
    const e = this.map.get(key);
    if (!e) return undefined;
    this.map.delete(key);
    this.map.set(key, e);
    return e.value;
  }
  has(key) { this.purge(); return this.map.has(key); }
  delete(key) { this.purge(); return this.map.delete(key); }
  get size() { this.purge(); return this.map.size; }
  keys() { this.purge(); return [...this.map.keys()]; }
}
module.exports = { LRUCache };
