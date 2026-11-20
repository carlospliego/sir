'use strict';
// Machine-wide resource locks for checks (checks.<name>.resources in .sir/config.yaml): one file per resource,
// <main checkout>/.sir/runs/locks/resource-<name>.lock, so checks in every worktree of the repo share them.
// The claim is lease.js's: write the whole record to a temp file and hard-link it into place (EEXIST = held),
// so no reader sees half a record. A lock is stale when its holder's pid is dead or it is past `expires` (the
// holder's timeout plus a margin); a stale lock is renamed away (one racer wins) and the claim retried.
// Waiting sleeps with Atomics.wait between tries, up to waitSec; names are sorted so two checks never deadlock.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const NAME = /^[a-z0-9][a-z0-9_.-]{0,40}$/i;
const POLL_MS = 100;
const MARGIN_SEC = 60;

const file = (dir, name) => path.join(dir, `resource-${name}.lock`);
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(1, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
function read(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }

function stale(rec, now = Date.now()) {
  if (!rec) return false; // unreadable: being written or removed; retry
  if (Number.isInteger(rec.pid) && !alive(rec.pid)) return true;
  const exp = Date.parse(rec.expires);
  return Number.isFinite(exp) && exp <= now;
}

function describe(name, rec) {
  if (!rec) return `resource "${name}" (holder unknown)`;
  const who = [rec.check ? `check ${rec.check}` : null, Number.isInteger(rec.pid) ? `pid ${rec.pid}` : null].filter(Boolean).join(', ');
  return `resource "${name}" held by ${who || 'an unknown holder'}${rec.cwd ? ` in ${rec.cwd}` : ''}${rec.acquired_at ? ` since ${rec.acquired_at}` : ''}`;
}

// One try at one lock: true when taken.
function tryTake(dir, name, rec) {
  const f = file(dir, name);
  const tmp = `${f}.${process.pid}.${rec.token}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(rec, null, 2) + '\n');
  try {
    fs.linkSync(tmp, f);
    return true;
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    const cur = read(f);
    if (!stale(cur)) return false;
    const moved = `${f}.stale.${process.pid}.${Date.now()}`;
    try { fs.renameSync(f, moved); } catch { return false; } // another racer moved it
    // Between the read and the rename another racer may have broken it and claimed it fresh: put that one back.
    const got = read(moved);
    if (got && cur && got.token !== cur.token && !stale(got)) { try { fs.linkSync(moved, f); } catch { /* a third claimed it */ } }
    try { fs.unlinkSync(moved); } catch { /* gone */ }
    return false; // the next try claims it
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* gone */ }
  }
}

function releaseOne(dir, name, token) {
  const f = file(dir, name);
  const cur = read(f);
  if (cur && cur.token === token) { try { fs.unlinkSync(f); } catch { /* gone */ } }
}

// Take every lock in `names` (sorted, deduplicated), waiting up to waitSec in all. holdSec is how long the
// holder may keep them (its timeout); the record expires MARGIN_SEC after that. Returns
// { ok: true, resources, waited_sec, release() } or { ok: false, resource, holder, reason, resources, waited_sec }
// having released whatever it took.
function acquire(dir, names, { waitSec = 900, holdSec = 900, check = null, cwd = null } = {}) {
  const resources = [...new Set(names)].sort();
  for (const n of resources) if (!NAME.test(n)) throw new Error(`invalid resource name "${n}"`);
  fs.mkdirSync(dir, { recursive: true });
  const token = crypto.randomBytes(8).toString('hex');
  const start = Date.now();
  const deadline = start + waitSec * 1000;
  const taken = [];
  const waited = () => Math.round((Date.now() - start) / 100) / 10;
  const release = () => { while (taken.length) releaseOne(dir, taken.pop(), token); };
  try {
    for (const name of resources) {
      for (;;) {
        const now = Date.now();
        const rec = { resource: name, pid: process.pid, check, cwd, token, acquired_at: new Date(now).toISOString(), expires: new Date(now + (holdSec + MARGIN_SEC) * 1000).toISOString() };
        if (tryTake(dir, name, rec)) { taken.push(name); break; }
        if (Date.now() >= deadline) {
          const holder = read(file(dir, name));
          release();
          return { ok: false, resource: name, holder, resources, waited_sec: waited(), reason: `waited ${waited()}s for ${describe(name, holder)}; the check did not run` };
        }
        sleep(Math.min(POLL_MS, deadline - Date.now()));
      }
    }
  } catch (e) {
    release();
    throw e;
  }
  return { ok: true, resources, waited_sec: waited(), release };
}

module.exports = { acquire, stale, NAME, MARGIN_SEC };
