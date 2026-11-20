'use strict';
// `sir yolo stage <initiative> --session <conductor>`: one build stage of a /sir:yolo run, in a fresh headless
// session. The session that typed /sir:yolo conducts (status, merge, init) and never builds, so its context stays
// small; each stage runs as `claude -p "/sir:build <brief|slug> --once"` (auto mode, nobody answering prompts, as
// `sir loop` runs one) and re-reads nothing from the stages before it. A real run conducted in one session reached
// about 121k tokens mid-initiative; stage sessions peak at what one stage needs.
//
// Before the stage the run is handed to the new session (its id chosen here, passed as --session-id), so the gate's
// yolo exemptions and secret guard bind to it exactly as to the typing session; after it, the run goes back to the
// conductor. A failed session, or one sir's hooks never traced (the gate would have been off), stops the run.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const yolo = require('./yolo');
const build = require('./build');
const loop = require('./loop');
const work = require('./work');
const depsLib = require('./deps');

function logStage(cwd, init, row) {
  try {
    const f = path.join(path.dirname(yolo.statePath(work.context(cwd), init)), 'stages.jsonl');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify(row) + '\n');
  } catch { /* the log is a convenience; the run and build state are the record */ }
}

// deps (tests): status, handTo, handBack, stop, buildStatus, spawn(cwd, args), traced(cwd, session), log, uuid.
function stage(cwd, init, { session = null, deps = {} } = {}) {
  const d = {
    status: yolo.status, handTo: yolo.handTo, handBack: yolo.handBack, stop: yolo.stop, buildStatus: build.status,
    spawn: loop.runStage, traced: (c, s) => build.hooksTraced(work.context(c), s), log: logStage,
    uuid: () => crypto.randomUUID(),
    // The main checkout's dependencies, installed with no prompt before the stage needs them (lib/deps.js).
    ensureDeps: (c) => { try { return depsLib.ensure(work.context(c)); } catch (e) { return { ran: false, error: e.message }; } },
    ...deps,
  };
  if (!session || session === true) return { ok: false, reason: '--session <id> is required: the session conducting the run' };
  const st = d.status(cwd, init);
  if (!st.ok) return st;
  if (st.next !== 'build') return { ok: false, reason: `no build stage is next: next is ${st.next}${st.detail ? ` (${st.detail})` : ''}` };
  const child = d.uuid();
  const h = d.handTo(cwd, init, child, { conductor: String(session) });
  if (!h.ok) return h;
  let remainingUsd = null;
  if (st.started) {
    const bs = d.buildStatus(cwd, st.slug);
    const lim = bs && bs.ok && bs.budget && bs.budget.limits && bs.budget.limits.max_usd;
    if (Number.isFinite(lim)) remainingUsd = lim - ((bs.budget.used && bs.budget.used.usd) || 0);
  }
  const installed = d.ensureDeps(cwd);
  let r;
  try {
    r = d.spawn(cwd, loop.stageArgs(st.started ? st.slug : st.brief, { remainingUsd, sessionId: child }));
  } finally {
    d.handBack(cwd, init, child);
  }
  const row = { ts: new Date().toISOString(), slug: st.slug, detail: st.detail, deps: installed, ...r, session: child, gate: loop.gateFor(cwd, child) };
  d.log(cwd, init, row);
  const out = { slug: st.slug, stage: st.detail, session: child, exit: r.exit, usd: r.usd, seconds: r.seconds, permission_denials: r.permission_denials || [], gate: row.gate, deps: installed };
  const halt = (reason) => { d.stop(cwd, init, { reason }); return { ok: false, stopped: true, reason, ...out }; };
  if (r.exit !== 0 || r.error) return halt(`the ${st.slug} stage session failed (exit ${r.exit}${r.error ? `: ${r.error}` : ''})`);
  if (!d.traced(cwd, child)) return halt(`sir's hooks did not run in the ${st.slug} stage session ${child} (no session_start trace): the policy gate and done-gate were off. A new session must load sir with its hooks: install the plugin, or, when this session loads it with --plugin-dir, set SIR_STAGE_ARGS to a JSON array of the flags a stage session needs (e.g. ["--plugin-dir", "<path>"])`);
  return { ok: true, ...out };
}

module.exports = { stage };
