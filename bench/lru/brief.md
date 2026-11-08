# LRU cache with TTL

Add `src/lru.js` exporting the class `LRUCache` (CommonJS: `module.exports = { LRUCache }`).

## new LRUCache(capacity, { ttlMs, now } = {})
- `capacity` is a positive integer; anything else throws a `RangeError`.
- `ttlMs` is optional. Left out, entries never expire. Given, it must be a positive number; anything else (0, a negative number, `NaN`, a non-number) throws a `RangeError`.
- `now` is optional: a function returning the current time in milliseconds (default `Date.now`). The cache calls it for every time-dependent decision, so tests can pass a fake clock.

## Methods
- `set(key, value)` stores the value and returns the cache. Setting a key that is already present replaces its value, makes it the most recently used, and restarts its TTL. When adding a key would exceed `capacity`, the least recently used entry is evicted.
- `get(key)` returns the value, or `undefined` when absent. A hit makes the key the most recently used. It does **not** extend the TTL.
- `has(key)` returns `true` or `false` and does **not** change recency.
- `delete(key)` returns `true` when it removed an entry, else `false`.
- `size` (a getter) is the number of entries present.
- `keys()` returns an array of the present keys, from least to most recently used.
- Keys are compared the way `Map` compares them.

## Expiry
An entry set at time `t` is expired once `now() - t >= ttlMs`. An expired entry is absent everywhere: `get` returns `undefined`, `has` and `delete` return `false`, it is not counted in `size` or listed by `keys()`, and it never takes up capacity (adding a key never evicts a live entry while an expired one is still stored).

Add tests for it.
