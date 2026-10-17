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

function claim(runs, id, { session, ttlSec = DEFAULT_TTL_SEC, now = Date.now() } = {}) {
  if (!session) throw new Error('a session id is required to claim a task');
  const f = leaseFile(runs, id);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const rec = { task_id: id, session, claimed_at: new Date(now).toISOString(), expires: new Date(now + ttlSec * 1000).toISOString() };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const fd = fs.openSync(f, 'wx');
      fs.writeSync(fd, JSON.stringify(rec, null, 2) + '\n');
      fs.closeSync(fd);
      return { ok: true, lease: rec, took_over: attempt > 0 };
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const cur = read(runs, id);
      if (cur && cur.session === session) {
        const renewed = { ...cur, expires: rec.expires };
        fs.writeFileSync(f, JSON.stringify(renewed, null, 2) + '\n');
        return { ok: true, lease: renewed, renewed: true };
      }
      if (cur && !expired(cur, now)) return { ok: false, held_by: cur.session, expires: cur.expires };
      // Expired (or unreadable): remove and retry the exclusive create; a racing claimer may win.
      try { fs.unlinkSync(f); } catch { /* someone else removed it */ }
    }
  }
  const cur = read(runs, id);
  return { ok: false, held_by: cur ? cur.session : 'unknown', expires: cur ? cur.expires : null };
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
  for (const f of fs.readdirSync(dir)) {
    const l = read(runs, f.replace(/\.json$/, ''));
    if (l && !expired(l, now) && l.session !== session) out[l.task_id] = l;
  }
  return out;
}

module.exports = { claim, release, read, heldByOthers, DEFAULT_TTL_SEC };
