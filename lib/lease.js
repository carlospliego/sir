'use strict';
// Task leases: one session works a task at a time. Acquired with an atomic exclusive create;
// expired leases can be taken over; the holder can renew or release.
const fs = require('fs');
const path = require('path');

const DEFAULT_TTL_SEC = 2 * 60 * 60;

function leaseFile(runs, id) { return path.join(runs, 'leases', `${id}.json`); }

function read(runs, id) {
  try { return JSON.parse(fs.readFileSync(leaseFile(runs, id), 'utf8')); } catch { return null; }
}

function expired(l, now = Date.now()) { return !l || Date.parse(l.expires) <= now; }

// Atomic claim: write the complete record to a unique temp file, then hard-link it into place
// (link fails with EEXIST if a lease exists), so no reader ever sees a half-written lease.
// Takeover of an expired lease renames it away first; only one racer can win that rename.
function claim(runs, id, { session, ttlSec = DEFAULT_TTL_SEC, now = Date.now() } = {}) {
  if (!session) throw new Error('a session id is required to claim a task');
  const f = leaseFile(runs, id);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const rec = { task_id: id, session, claimed_at: new Date(now).toISOString(), expires: new Date(now + ttlSec * 1000).toISOString() };
  const tmp = `${f}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(rec, null, 2) + '\n');
  try {
    let tookOver = false;
    for (let attempt = 0; attempt < 20; attempt++) {
      try {
        fs.linkSync(tmp, f);
        return { ok: true, lease: rec, took_over: tookOver };
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
      }
      const cur = read(runs, id);
      if (cur && cur.session === session) {
        const renewed = { ...cur, expires: rec.expires };
        fs.writeFileSync(tmp, JSON.stringify(renewed, null, 2) + '\n');
        fs.renameSync(tmp, f);
        return { ok: true, lease: renewed, renewed: true };
      }
      if (cur && !expired(cur, now)) return { ok: false, held_by: cur.session, expires: cur.expires };
      if (!cur) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10); continue; } // unreadable: retry
      try { fs.renameSync(f, `${f}.expired.${process.pid}.${Date.now()}`); tookOver = true; } catch { /* another racer moved it */ }
    }
    const cur = read(runs, id);
    return { ok: false, held_by: cur ? cur.session : 'unknown', expires: cur ? cur.expires : null };
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* renamed or gone */ }
  }
}

function release(runs, id, { session, force = false } = {}) {
  const cur = read(runs, id);
  if (!cur) return { ok: true, released: false };
  if (!force && cur.session !== session && !expired(cur)) return { ok: false, held_by: cur.session };
  fs.unlinkSync(leaseFile(runs, id));
  return { ok: true, released: true };
}

function heldByOthers(runs, session, now = Date.now()) {
  const dir = path.join(runs, 'leases');
  if (!fs.existsSync(dir)) return {};
  const out = {};
  for (const f of fs.readdirSync(dir).filter((x) => /^[^.]+\.json$/.test(x))) {
    const l = read(runs, f.replace(/\.json$/, ''));
    if (l && !expired(l, now) && l.session !== session) out[l.task_id] = l;
  }
  return out;
}

module.exports = { claim, release, read, heldByOthers, DEFAULT_TTL_SEC };
