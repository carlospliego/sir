'use strict';
// `sir yolo stage <initiative> --session <conductor>`: one build stage of a /sir:yolo run, in a fresh headless
// session. The session that typed /sir:yolo conducts (status, merge, init) and never builds, so its context stays
// small; each stage runs as `claude -p "/sir:build <brief|slug> --once"` (auto mode, nobody answering prompts, as
// `sir loop` runs one) and re-reads nothing from the stages before it. A real run conducted in one session reached
// about 121k tokens mid-initiative; stage sessions peak at what one stage needs.
//
// Before the stage the run is handed to the new session (its id chosen here, passed as --session-id), so the gate's
// yolo exemptions and secret guard bind to it exactly as to the typing session; after it, the run goes back to the
// conductor. A build that stopped is resumed once in a fresh stage, then parked (budget: parked at once); a stage
// session that fails is tried once more, then its feature is parked. The run goes on with the rest. Only a stage
// session sir's hooks never traced (the gate would have been off) stops the run: every later stage would be the same.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const yolo = require('./yolo');
const build = require('./build');
const loop = require('./loop');
const work = require('./work');
const depsLib = require('./deps');

// Retries of one feature's stops, across reasons: a build that keeps stopping somewhere new is parked after these.
const MAX_RECOVERIES = 3;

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
    park: (c, i, slug, reason) => yolo.park(c, i, slug, { reason, internal: true }), retry: yolo.noteRetry,
    resume: (c, slug) => build.resume(c, slug),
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
  const parkIt = (reason) => { const p = d.park(cwd, init, st.slug, reason) || {}; return { ok: true, slug: st.slug, parked: st.slug, reason, blocked: p.blocked || [], done: !!p.done }; };
  let retried = null;
  if (st.recover) {
    if (st.recover.budget) return parkIt(`its budget is spent: ${st.recover.reason}`);
    if (st.recover.retries >= 1) return parkIt(`stopped again after a retry: ${st.recover.reason}`);
    if ((st.recover.total || 0) >= MAX_RECOVERIES) return parkIt(`stopped ${st.recover.total + 1} times: ${st.recover.reason}`);
    d.retry(cwd, init, st.slug, 'stop', st.recover.reason);
    d.resume(cwd, st.slug);
    retried = st.recover.reason;
  }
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
  const out = { slug: st.slug, stage: st.detail, ...(retried ? { retried } : {}), session: child, exit: r.exit, usd: r.usd, seconds: r.seconds, permission_denials: r.permission_denials || [], denied_calls: deniedCalls(r.denied), gate: row.gate, deps: installed };
  const halt = (reason) => { d.stop(cwd, init, { reason }); return { ok: false, stopped: true, reason, ...out }; };
  if (r.exit !== 0 || r.error) {
    const why = `the ${st.slug} stage session failed (exit ${r.exit}${r.error ? `: ${r.error}` : ''})`;
    if (d.retry(cwd, init, st.slug, 'stage_failure') >= 2) return { ...out, ...parkIt(`${why}, twice`) };
    return { ok: true, ...out, failed: why, note: 'the next stage tries it again in a fresh session' };
  }
  d.retry(cwd, init, st.slug, 'stage_ok');
  if (!d.traced(cwd, child)) return halt(`sir's hooks did not run in the ${st.slug} stage session ${child} (no session_start trace): the policy gate and done-gate were off. A new session must load sir with its hooks: install the plugin, or, when this session loads it with --plugin-dir, set SIR_STAGE_ARGS to a JSON array of the flags a stage session needs (e.g. ["--plugin-dir", "<path>"])`);
  return { ok: true, ...out };
}

// Claude Code's denials with what each call was: `Bash <command>`, `Write <path>` (the tool name alone says nothing).
function deniedCalls(denied) {
  return (Array.isArray(denied) ? denied : []).map((d) => {
    const i = d.tool_input || {};
    const what = i.command || i.file_path || i.path || i.url || i.pattern || '';
    return `${d.tool_name || 'unknown'}${what ? ` ${String(what).replace(/\s+/g, ' ').slice(0, 200)}` : ''}`;
  });
}

module.exports = { stage };
