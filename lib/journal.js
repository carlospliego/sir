'use strict';
// Idempotency journal: claim-before-execute for side-effecting operations.
// An op whose key is already `done` returns the recorded result instead of running again; a key
// claimed by someone else less than ttl ago is "in progress"; a failed or stale claim may retry.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class InProgress extends Error {
  constructor(key, entry) { super(`operation "${key}" is already in progress (claimed ${entry.at} by ${entry.by || 'another process'})`); this.code = 'IN_PROGRESS'; }
}

function file(runs) { return path.join(runs, 'journal.jsonl'); }

function latest(runs, key) {
  const f = file(runs);
  if (!fs.existsSync(f)) return null;
  let last = null;
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!l) continue;
    try { const e = JSON.parse(l); if (e.key === key) last = e; } catch { /* skip */ }
  }
  return last;
}

function append(runs, entry) {
  fs.mkdirSync(runs, { recursive: true });
  fs.appendFileSync(file(runs), JSON.stringify({ ...entry, at: new Date().toISOString() }) + '\n');
}

// Exclusive per-key critical section using an atomic mkdir.
function withKeyLock(runs, key, fn) {
  const dir = path.join(runs, 'locks', `journal-${crypto.createHash('sha1').update(key).digest('hex').slice(0, 16)}`);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const start = Date.now();
  for (;;) {
    try { fs.mkdirSync(dir); break; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      try { if (Date.now() - fs.statSync(dir).mtimeMs > 60000) { fs.rmdirSync(dir); continue; } } catch { continue; }
      if (Date.now() - start > 10000) throw new Error(`timed out waiting for journal lock on ${key}`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  try { return fn(); } finally { try { fs.rmdirSync(dir); } catch { /* gone */ } }
}

function once(runs, key, op, fn, { ttlMs = 15 * 60 * 1000, by = null, now = Date.now() } = {}) {
  const claimed = withKeyLock(runs, key, () => {
    const e = latest(runs, key);
    if (e && e.status === 'done') return { replayed: true, result: e.result };
    if (e && e.status === 'claimed' && now - Date.parse(e.at) < ttlMs) throw new InProgress(key, e);
    append(runs, { key, op, status: 'claimed', by });
    return null;
  });
  if (claimed) return claimed;
  try {
    const result = fn();
    append(runs, { key, op, status: result && result.ok === false ? 'failed' : 'done', by, result });
    return { replayed: false, result };
  } catch (err) {
    append(runs, { key, op, status: 'failed', by, error: err.message });
    throw err;
  }
}

module.exports = { once, latest, InProgress };
