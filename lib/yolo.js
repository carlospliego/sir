'use strict';
// /sir:yolo mechanics: build a whole initiative, one roadmap feature after another, each with /sir:build from its
// brief, merging every green PR and fast-forwarding the default branch before the next. After a `scaffold`
// feature merges, init runs again on the next build's branch with the settings it detects.
//
// It is a thin layer over /sir:build: `sir yolo status` says what comes next from files sir already writes
// (the yolo state, each build's state, its saved `sir ship ready` result), so a compacted or restarted session
// picks up where it was. State: .sir/runs/yolo/<initiative>/state.json. The marker .sir/runs/yolo-marker.json
// lets the policy gate allow `sir ship pr` for the current build branch and `sir yolo merge`, in that session
// only, while the run is active; `sir yolo start` writes it only when this session's transcript shows a person
// typed /sir:yolo <initiative>.
//
// The typing session conducts; it never builds. Each build stage runs in a fresh headless session (`sir yolo stage`,
// lib/yolo-stage.js) whose id sir picks: the run is handed to it for the stage (`handTo`) and back to the conductor
// after (`handBack`), so the marker binds the gate to whichever session is working, and no stage re-reads the
// context of the ones before it.
//
// The run never stops for what sir can work around (5.23.0): a build that stops is resumed once in a fresh stage,
// then parked, and every feature that depends on it (all of them, for the scaffold) is skipped; the rest go on.
// A secret-guard denial blocks the action and is reported at the end, never a stop. Only what a person must act on
// halts the run: a merge GitHub refuses (branch protection), a main checkout sir cannot put back on the default
// branch, or a stage session sir's hooks did not run in.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const work = require('./work');
const repo = require('./repo');
const plan = require('./plan');
const build = require('./build');
const github = require('./github');

const MARKER_TTL_MS = 12 * 60 * 60 * 1000;
const SCAFFOLD = 'scaffold';
const refuse = (reason, extra = {}) => ({ ok: false, reason, ...extra });

function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

const rootOf = (cwd, ctx) => repo.mainRoot(cwd) || ctx.root;
const statePath = (ctx, init) => path.join(ctx.runs, 'yolo', init, 'state.json');
const markerPath = (ctx) => path.join(ctx.runs, 'yolo-marker.json');
const posix = (p) => p.split(path.sep).join('/');

function readState(ctx, init) {
  try { return JSON.parse(fs.readFileSync(statePath(ctx, init), 'utf8')); } catch { return null; }
}

function writeState(ctx, init, state) {
  const f = statePath(ctx, init);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(state, null, 2) + '\n');
  return state;
}

function readMarker(ctx) {
  try { return JSON.parse(fs.readFileSync(markerPath(ctx), 'utf8')); } catch { return null; }
}

function writeMarker(ctx, state, branch) {
  const rec = {
    skill: 'yolo', initiative: state.initiative, session_id: state.session, branch,
    set_at: new Date().toISOString(), expires: new Date(Date.now() + MARKER_TTL_MS).toISOString(),
  };
  fs.mkdirSync(ctx.runs, { recursive: true });
  fs.writeFileSync(markerPath(ctx), JSON.stringify(rec, null, 2) + '\n');
  return rec;
}

function clearMarker(ctx, init) {
  const m = readMarker(ctx);
  if (m && (!init || m.initiative === init)) { try { fs.unlinkSync(markerPath(ctx)); } catch { /* gone */ } }
}

// ---------------------------------------------------------------- the queue

// Every roadmap feature in phase order, with its brief. Errors name what is missing.
function queueOf(ctx, init) {
  const dir = path.join(ctx.workDir, 'initiatives', init);
  const roadmap = path.join(dir, 'roadmap.md');
  if (!fs.existsSync(roadmap)) return { error: `no initiative "${init}": ${posix(path.relative(ctx.root, roadmap))} is missing (create it with /sir:plan initiative ${init})` };
  const phases = plan.parseRoadmap(fs.readFileSync(roadmap, 'utf8'));
  if (!phases || !phases.length) return { error: `work/initiatives/${init}/roadmap.md has no phase table with features` };
  const queue = [];
  const missing = [];
  const byPhase = new Map(phases.map((p) => [p.phase, p]));
  for (const ph of phases) {
    const deps = (ph.deps || []).flatMap((d) => (byPhase.get(d) || { features: [] }).features);
    for (const slug of ph.features) {
      const brief = posix(path.relative(ctx.root, path.join(ctx.workDir, 'briefs', `${slug}.md`)));
      if (!plan.SLUG_RE.test(slug)) return { error: `roadmap feature "${slug}" is not a kebab-case slug` };
      if (!fs.existsSync(path.join(ctx.root, brief))) missing.push(brief);
      queue.push({ slug, phase: ph.phase, brief, deps });
    }
  }
  if (missing.length) return { error: `briefs missing: ${missing.join(', ')} (run sir plan briefs ${init}, as /sir:plan initiative does)` };
  return { queue };
}

// ---------------------------------------------------------------- proof that a person typed /sir:yolo

// The transcript the session's SessionStart (or Stop) trace row names, or null.
function transcriptOf(ctx, session) {
  let file = null;
  try {
    for (const r of require('./trace').read(ctx)) if (r.session === session && r.transcript && r.event !== 'subagent_stop') file = r.transcript;
  } catch { return null; }
  return file;
}

const COMMAND_RE = /^\s*(?:<command-message>[^<]*<\/command-message>\s*)?<command-name>\/(?:sir:)?yolo<\/command-name>\s*(?:<command-args>([^<]*)<\/command-args>)?/;

// The initiative a person-typed /sir:yolo named in this transcript (the last one), or null. Only a main-thread
// user row whose whole content is the slash command counts: a tool result (what a command the model ran
// printed) is never a user's typing, and a sidechain row is a subagent's.
function typedInitiatives(file) {
  if (!file || !fs.existsSync(file)) return [];
  const found = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.includes('yolo</command-name>')) continue;
    let r;
    try { r = JSON.parse(line); } catch { continue; }
    if (!r || r.type !== 'user' || r.isSidechain || r.toolUseResult !== undefined) continue;
    if (r.origin && r.origin.kind && r.origin.kind !== 'human') continue;
    const c = r.message && r.message.content;
    let text = null;
    if (typeof c === 'string') text = c;
    else if (Array.isArray(c) && c.length && c.every((b) => b && b.type === 'text')) text = c.map((b) => b.text).join('\n');
    if (text == null) continue;
    const m = COMMAND_RE.exec(text);
    if (m) found.push(String(m[1] || '').trim().split(/\s+/)[0] || '');
  }
  return found;
}

// ---------------------------------------------------------------- status

// Read-only: what the run does next. next = build | init | merge | stopped | done.
//   build  — /sir:build the feature `slug` (from `brief` when `started` is false; resume it otherwise)
//   init   — the scaffold merged: sir yolo init re-runs init on the next build's branch
//   merge  — the feature's build is done (green PR): sir yolo merge
function status(cwd, init) {
  const ctx = work.context(cwd);
  if (!plan.SLUG_RE.test(String(init))) return refuse(`initiative must be lowercase kebab-case (got "${init}")`);
  const state = readState(ctx, init);
  if (!state) return refuse(`no /sir:yolo run for "${init}": type /sir:yolo ${init} to start one`);
  const merged = state.merged || {};
  const rows = [];
  let next = null;
  let detail = null;
  let current = null;
  let recover = null;
  const out = outOf(state);
  for (const item of state.queue) {
    const row = { slug: item.slug, phase: item.phase, brief: item.brief, state: 'pending' };
    rows.push(row);
    if (merged[item.slug]) { row.state = 'merged'; row.pr = merged[item.slug].pr; continue; }
    if (out.has(item.slug)) { Object.assign(row, out.get(item.slug)); continue; }
    if (next) continue;
    current = item;
    const bst = build.readState(ctx, item.slug);
    if (needsInit(state)) { next = 'init'; detail = `${SCAFFOLD} merged: init picks up its checks on build/${item.slug}`; row.state = 'next'; continue; }
    if (!bst) { next = 'build'; detail = `start ${item.slug} from ${item.brief}`; row.state = 'next'; continue; }
    const bs = build.status(cwd, item.slug);
    if (!bs.ok) { next = 'stopped'; detail = `${item.slug}: ${bs.reason || 'build status failed'}`; row.state = 'stopped'; continue; }
    // A stopped build is not a run stop: sir yolo stage resumes it once in a fresh session, then parks it.
    if (bs.next === 'stopped') { next = 'build'; detail = `recover ${item.slug}: it stopped: ${bs.detail}`; row.state = 'stopped'; recover = { reason: String(bs.detail || 'stopped'), budget: /^budget exceeded/.test(String(bs.detail || '')), retries: (() => { const r = (state.retries || {})[item.slug]; return r && r.reason === String(bs.detail || 'stopped') ? r.n : 0; })(), total: ((state.retries || {})[item.slug] || {}).total || 0 }; continue; }
    if (bs.next === 'done') { next = 'merge'; detail = `${item.slug}: PR #${bs.shipped && bs.shipped.pr} is green`; row.state = 'green'; row.pr = bs.shipped && bs.shipped.pr; continue; }
    next = 'build'; detail = `resume ${item.slug} at ${bs.next}${bs.detail ? ` (${bs.detail})` : ''}`; row.state = 'building';
  }
  if (state.stopped) { next = 'stopped'; detail = state.stopped.reason; }
  if (!next) next = needsInit(state) ? 'init' : 'done';
  if (next === 'init' && !current) detail = `${SCAFFOLD} merged and no feature follows it`;
  return {
    ok: true, initiative: init, next, detail,
    slug: current ? current.slug : null, brief: current ? current.brief : null,
    started: !!(current && build.readState(ctx, current.slug)),
    queue: rows, merged: Object.keys(merged).length, total: state.queue.length,
    ...(recover ? { recover } : {}),
    parked: rows.filter((r) => r.state === 'parked').map((r) => ({ slug: r.slug, reason: r.reason })),
    blocked: rows.filter((r) => r.state === 'blocked').map((r) => ({ slug: r.slug, by: r.blocked_by })),
    guard_denials: guardHits(ctx, state),
    init: state.init || null, stopped: state.stopped || null, session: state.session,
  };
}

// The run's denials of a rule that guards secrets, since it started: the action was blocked, the run went on, and the
// end-of-run report lists them for a person to read. From the gate's decision log, deterministic.
function guardHit(ctx, state) { return guardHits(ctx, state)[0] || null; }
function guardHits(ctx, state) {
  const hits = [];
  if (!state || !state.session) return hits;
  const since = Date.parse(state.started) || 0;
  const stop = require('./policy').YOLO_STOP_RULES;
  // The run moves to a new session every stage (sir yolo stage): a denial in any of them counts.
  const sessions = new Set([state.session, ...(state.stage_sessions || [])]);
  for (const f of ['policy-decisions.jsonl.1', 'policy-decisions.jsonl']) {
    let text = '';
    try { text = fs.readFileSync(path.join(ctx.runs, f), 'utf8'); } catch { continue; }
    for (const line of text.split('\n')) {
      if (!line || !line.includes('"deny"')) continue;
      let r;
      try { r = JSON.parse(line); } catch { continue; }
      if (r.decision === 'deny' && sessions.has(r.session) && stop.includes(r.rule) && Date.parse(r.ts) >= since) {
        hits.push({ rule: r.rule, at: r.ts, session: r.session, what: String(r.input || r.summary || r.message || '').slice(0, 160) });
      }
    }
  }
  return hits;
}

// Features out of the run: parked (with why), and every feature that depends on one, which is skipped (blocked).
// Nothing builds on a parked scaffold. State only: no git, no gh.
function outOf(state) {
  const out = new Map();
  const parked = state.parked || {};
  for (const item of state.queue) {
    if ((state.merged || {})[item.slug]) continue;
    if (parked[item.slug]) { out.set(item.slug, { state: 'parked', reason: parked[item.slug].reason }); continue; }
    const by = (item.deps || []).find((d) => out.has(d)) || (item.slug !== SCAFFOLD && out.has(SCAFFOLD) ? SCAFFOLD : null);
    if (by) out.set(item.slug, { state: 'blocked', blocked_by: by });
  }
  return out;
}

// The first feature still to build (not merged, parked or blocked), or undefined.
function openItem(state) {
  const out = outOf(state);
  return state.queue.find((q) => !(state.merged || {})[q.slug] && !out.has(q.slug));
}

// The run is over once nothing is left to build and init is not owed: done, the marker cleared.
function finishIfDone(ctx, init, state) {
  if (state.done || state.stopped || openItem(state) || needsInit(state)) return false;
  state.done = new Date().toISOString();
  writeState(ctx, init, state);
  clearMarker(ctx, init);
  return true;
}

// The scaffold merged and init has not run since.
function needsInit(state) {
  return !!((state.merged || {})[SCAFFOLD] && !state.init);
}

// A lightweight check for the Stop hook: is a run active for this session (not stopped, not done, its current
// build not stopped)? It reads state files only, never git or gh.
function activeFor(cwd, session) {
  let ctx;
  try { ctx = work.context(cwd); } catch { return null; }
  const m = readMarker(ctx);
  if (!m || !m.initiative || !session || m.session_id !== session) return null;
  const state = readState(ctx, m.initiative);
  if (!state || state.stopped || state.done || state.session !== session) return null;
  const merged = state.merged || {};
  const item = openItem(state);
  if (!item && !needsInit(state)) return null;
  return { initiative: m.initiative, slug: item ? item.slug : null, merged: Object.keys(merged).length, total: state.queue.length, stage_active: state.stage_active || null };
}

// For `sir build status`: the initiative an active run builds `slug` for, or null. A build under /sir:yolo
// asks no question round: plan takes its own recommendations.
function runFor(ctx, slug) {
  const m = readMarker(ctx);
  if (!m || !m.initiative) return null;
  const state = readState(ctx, m.initiative);
  if (!state || state.stopped || state.done) return null;
  return state.queue.some((q) => q.slug === slug) ? m.initiative : null;
}

// ---------------------------------------------------------------- abandon

// Undo a run, from the owner's terminal (the gate refuses it from Claude [owner-only]): every build branch of its
// queue, the task worktrees, branches and run state of each build's imported tasks, the build and run state, the
// marker, and each build's review runs with the ledger rows they added. --reset also puts the default branch back at
// the commit the run started from, but only when nothing merged: a merged PR is on the forge, and is reverted there.
// The trace and policy decision logs are history and stay.
function abandon(cwd, init, { reset = false } = {}) {
  const ctx = work.context(cwd);
  const root = rootOf(cwd, ctx);
  if (!plan.SLUG_RE.test(String(init))) return refuse(`initiative must be lowercase kebab-case (got "${init}")`);
  const state = readState(ctx, init);
  if (!state) return refuse(`no /sir:yolo run for "${init}"`);
  const def = ctx.config.project.default_branch;
  const merged = Object.entries(state.merged || {});
  if (reset && merged.length) return refuse(`${merged.map(([s, m]) => `${s} (PR #${m.pr})`).join(', ')} merged: the default branch is on the forge with them. Revert those PRs on GitHub instead, then run this without --reset`);
  if (reset && !state.base) return refuse('this run did not record the commit it started from (it began before sir 5.17): reset the default branch yourself, then run this without --reset');
  const dirty = require('./gitinfo').preflight(root, { work: ctx.config.paths.work, fetch: false }).dirty_outside_sir;
  if (dirty.length) return refuse(`tracked changes outside sir state in the main checkout: ${dirty.slice(0, 5).join(', ')} (commit or stash them first)`);
  const builds = state.queue.map((q) => q.slug);
  const branches = builds.map((s) => `build/${s}`);
  const removed = { branches: [], worktrees: [], tasks: [], builds: [], reviews: [], ledger_rows: 0 };
  if (repo.currentBranch(root) !== def) {
    const co = git(root, ['checkout', '-q', def]);
    if (co.code !== 0) return refuse(`could not switch to ${def}: ${co.err || co.out}`);
  }
  const rm = (p) => { try { fs.rmSync(p, { recursive: true, force: true }); return true; } catch { return false; } };
  for (const slug of builds) {
    const br = `build/${slug}`;
    const exists = git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${br}`]).code === 0;
    if (exists) {
      let tj = null;
      try { tj = JSON.parse(git(root, ['show', `${br}:${posix(path.relative(root, path.join(ctx.workDir, 'specs', slug, 'tasks.json')))}`]).out); } catch { /* no plan yet */ }
      for (const id of ((tj && tj.tasks) || []).map((t) => t.imported_as).filter(Boolean)) {
        const tdir = path.join(ctx.runs, 'tasks', id);
        let ts = null;
        try { ts = JSON.parse(fs.readFileSync(path.join(tdir, 'state.json'), 'utf8')); } catch { /* never run */ }
        if (ts && ts.worktree && fs.existsSync(ts.worktree)) { git(root, ['worktree', 'remove', '--force', ts.worktree]); removed.worktrees.push(posix(path.relative(root, ts.worktree))); }
        if (ts && ts.branch && git(root, ['branch', '-D', ts.branch]).code === 0) removed.branches.push(ts.branch);
        if (rm(tdir) && ts) removed.tasks.push(id);
      }
      if (git(root, ['branch', '-D', br]).code === 0) removed.branches.push(br);
    }
    if (fs.existsSync(path.join(ctx.runs, 'build', slug)) && rm(path.join(ctx.runs, 'build', slug))) removed.builds.push(slug);
  }
  git(root, ['worktree', 'prune']);
  const reviewRoot = path.join(ctx.runs, 'review');
  for (const prof of (() => { try { return fs.readdirSync(reviewRoot); } catch { return []; } })()) {
    const pdir = path.join(reviewRoot, prof);
    const ids = new Set();
    for (const id of (() => { try { return fs.readdirSync(pdir); } catch { return []; } })()) {
      try { const m = JSON.parse(fs.readFileSync(path.join(pdir, id, 'run.json'), 'utf8')); if (branches.includes(m.branch)) { ids.add(id); rm(path.join(pdir, id)); removed.reviews.push(`${prof}/${id}`); } } catch { /* not a run */ }
    }
    const lp = path.join(pdir, 'known-findings.jsonl');
    if (ids.size && fs.existsSync(lp)) {
      const rows = fs.readFileSync(lp, 'utf8').split('\n').filter(Boolean);
      const keep = rows.filter((l) => { try { return !ids.has(JSON.parse(l).first_seen_run); } catch { return true; } });
      removed.ledger_rows += rows.length - keep.length;
      fs.writeFileSync(lp, keep.length ? keep.join('\n') + '\n' : '');
    }
  }
  clearMarker(ctx, init);
  rm(path.join(ctx.runs, 'yolo', init));
  let resetTo = null;
  if (reset) {
    const r = git(root, ['reset', '-q', '--hard', state.base]);
    if (r.code !== 0) return refuse(`removed the run, but could not reset ${def} to ${state.base.slice(0, 12)}: ${r.err || r.out}`, { removed });
    resetTo = state.base;
  }
  const remote = branches.filter((b) => git(root, ['ls-remote', '--exit-code', '--heads', 'origin', b]).code === 0);
  return { ok: true, initiative: init, on: def, removed, reset_to: resetTo, ...(remote.length ? { left_on_origin: remote, note: `these branches (and any open PRs from them) are still on origin: close the PRs and delete the branches there` } : {}) };
}

// ---------------------------------------------------------------- start

function start(cwd, init, { session = null } = {}) {
  const ctx = work.context(cwd);
  const root = rootOf(cwd, ctx);
  if (!plan.SLUG_RE.test(String(init))) return refuse(`initiative must be lowercase kebab-case (got "${init}")`);
  if (!session || session === true) return refuse('--session <id> is required: the run is bound to the session that typed /sir:yolo');
  session = String(session);
  const q = queueOf(ctx, init);
  if (q.error) return refuse(q.error);
  if (!build.hooksTraced(ctx, session)) return refuse(`sir's hooks are not running in session ${session} (no session_start trace): the policy gate and done-gate would be off. Enable the sir plugin with its hooks and type /sir:yolo ${init} again`);
  const typed = typedInitiatives(transcriptOf(ctx, session));
  if (!typed.includes(init)) {
    return refuse(`no /sir:yolo ${init} typed in session ${session}: an unattended run that merges PRs starts only from the command a person types (it cannot be started by the model or another skill)`);
  }
  for (const d of (() => { try { return fs.readdirSync(path.join(ctx.runs, 'yolo')); } catch { return []; } })()) {
    if (d === init) continue;
    const other = readState(ctx, d);
    if (other && !other.stopped && !other.done) return refuse(`another /sir:yolo run (${d}) is active: stop it first (sir yolo stop ${d} --reason "…")`);
  }
  // The sandbox exemptions come first: a sandboxed gh cannot verify TLS on macOS and calls a valid token invalid.
  const box = require('./readiness').ensureRunSandbox(root);
  if (!box.ok) return refuse(box.reason);
  const alone = require('./readiness').needsOwnCall(root, 'sir yolo start');
  if (alone) return alone;
  const auth = github.authStatus(root);
  if (!auth.ok) return refuse(`gh cannot reach GitHub: ${auth.error}`);
  const def = ctx.config.project.default_branch;
  const current = repo.currentBranch(root);
  const builds = new Set(q.queue.map((x) => `build/${x.slug}`));
  if (current !== def && !builds.has(current)) return refuse(`the main checkout is on ${current}: switch it to ${def} (or to a build branch of this initiative) first`);

  const existing = readState(ctx, init);
  const steps = [];
  let state;
  if (existing) {
    state = existing;
    // Queue edits since the last run (a feature added to the roadmap) are taken; merged features stay merged.
    state.queue = q.queue;
    const was = state.stage_active ? state.conductor : state.session;
    if (was !== session) steps.push(`moved the run from session ${was} to ${session}`);
    if (state.stage_active) steps.push(`dropped the hand-off to stage session ${state.stage_active}, which did not hand the run back`);
    state.session = session;
    if (state.stopped) { steps.push(`cleared the stop: ${state.stopped.reason}`); state.stopped = null; }
    state.done = null;
    // A person typing /sir:yolo again gives every parked feature, and the ones it blocked, a fresh start.
    for (const [slug, p] of Object.entries(state.parked || {})) steps.push(`unparked ${slug}: ${p.reason}`);
    state.parked = {};
    state.retries = {};
    const item = openItem(state);
    const bst = item ? build.readState(ctx, item.slug) : null;
    if (bst && bst.stopped) {
      build.resume(cwd, item.slug);
      steps.push(`resumed build ${item.slug}: ${bst.stopped.reason}`);
    }
  } else {
    state = { initiative: init, session, started: new Date().toISOString(), base: (git(root, ['rev-parse', '--verify', '--quiet', def]).out || '').trim() || null, queue: q.queue, merged: {}, init: null, stopped: null, done: null };
    steps.push(`queued ${q.queue.length} feature(s) from work/initiatives/${init}/roadmap.md`);
  }
  state.stage_active = null;
  state.conductor = null;
  state.stage_sessions = [];
  writeState(ctx, init, state);
  const st = status(cwd, init);
  writeMarker(ctx, state, st.slug ? `build/${st.slug}` : null);
  const warnings = [];
  try {
  } catch { /* advisory */ }
  try { if (require('./policy').load(root).mode !== 'enforce') warnings.push('the policy is in warn mode: outward actions are logged, not stopped'); } catch { /* advisory */ }
  return { ok: true, resumed: !!existing, initiative: init, steps, next: st.next, detail: st.detail, queue: st.queue, ...(warnings.length ? { warnings } : {}) };
}

// ---------------------------------------------------------------- stop

function stop(cwd, init, { reason }) {
  const ctx = work.context(cwd);
  const state = readState(ctx, init);
  if (!state) return refuse(`no /sir:yolo run for "${init}"`);
  if (!reason || reason === true) return refuse('--reason is required');
  state.stopped = { reason: String(reason), at: new Date().toISOString() };
  writeState(ctx, init, state);
  clearMarker(ctx, init);
  return { ok: true, initiative: init, stopped: state.stopped };
}

// Park a feature: the run goes on without it and every feature that depends on it, and the end-of-run report says
// why. Called by sir yolo stage (a build that stopped again after its retry, a stage session that failed twice), by
// sir yolo merge (a PR that cannot be merged as built), and by the conductor on no progress.
function park(cwd, init, slug, { reason, session = null, internal = false }) {
  const ctx = work.context(cwd);
  let state;
  if (internal) state = readState(ctx, init);
  else { const o = own(ctx, init, session); if (o.error) return o.error; state = o.state; }
  if (!state) return refuse(`no /sir:yolo run for "${init}"`);
  if (!reason || reason === true) return refuse('--reason is required');
  if (!slug || slug === true) slug = (openItem(state) || {}).slug;
  if (!state.queue.some((q) => q.slug === slug)) return refuse(`${slug} is not a feature of ${init}`);
  if ((state.merged || {})[slug]) return refuse(`${slug} is already merged`);
  state.parked = { ...(state.parked || {}), [slug]: { reason: String(reason), at: new Date().toISOString() } };
  writeState(ctx, init, state);
  const done = finishIfDone(ctx, init, state);
  if (!done && !state.stopped) { const n = openItem(state); writeMarker(ctx, state, n ? `build/${n.slug}` : null); }
  const blocked = [...outOf(state)].filter(([, v]) => v.state === 'blocked').map(([k]) => k);
  return { ok: true, initiative: init, parked: slug, reason: String(reason), blocked, done };
}

// Count one more recovery of a feature; returns the new count. 'stop': a retry of a build that stopped, counted per
// stop reason (a build that gets past one stop and meets another gets a retry for that one too). 'stage_failure': a
// stage session that failed; 'stage_ok' clears that count, so only failures in a row park a feature.
function noteRetry(cwd, init, slug, kind = 'stop', reason = null) {
  const ctx = work.context(cwd);
  const state = readState(ctx, init);
  if (!state) return 0;
  let n = 0;
  if (kind === 'stop') {
    const prev = (state.retries || {})[slug];
    n = prev && prev.reason === reason ? prev.n + 1 : 1;
    state.retries = { ...(state.retries || {}), [slug]: { n, reason, total: ((prev && prev.total) || 0) + 1 } };
  } else if (kind === 'stage_ok') {
    if (!(state.stage_failures || {})[slug]) return 0;
    delete state.stage_failures[slug];
  } else {
    n = ((state.stage_failures || {})[slug] || 0) + 1;
    state.stage_failures = { ...(state.stage_failures || {}), [slug]: n };
  }
  writeState(ctx, init, state);
  return n;
}

// Hand the run from its conducting session to the stage session about to start (its id chosen by sir yolo stage),
// so the marker binds the gate's yolo exemptions and secret guard to it for the stage. Only the session that owns the
// run, while no stage is out: a stage session cannot start a stage of its own.
function handTo(cwd, init, session, { conductor }) {
  const ctx = work.context(cwd);
  const o = own(ctx, init, conductor);
  if (o.error) return o.error;
  const { state } = o;
  if (state.stage_active) return refuse(`a stage is already running in session ${state.stage_active}`);
  state.conductor = state.session;
  state.stage_active = String(session);
  state.session = state.stage_active;
  state.stage_sessions = [...(state.stage_sessions || []), state.session];
  writeState(ctx, init, state);
  const st = status(cwd, init);
  writeMarker(ctx, state, st.slug ? `build/${st.slug}` : null);
  return { ok: true, session: state.session };
}

// The stage session ended: the run goes back to its conductor. A run stopped meanwhile stays stopped.
function handBack(cwd, init, session) {
  const ctx = work.context(cwd);
  const state = readState(ctx, init);
  if (!state || state.stage_active !== String(session)) return refuse(`session ${session} does not hold the /sir:yolo ${init} run`);
  state.session = state.conductor;
  state.stage_active = null;
  state.conductor = null;
  writeState(ctx, init, state);
  if (!state.stopped && !state.done) {
    const st = status(cwd, init);
    writeMarker(ctx, state, st.slug ? `build/${st.slug}` : null);
  }
  return { ok: true, session: state.session };
}

// ---------------------------------------------------------------- merge

const mergeMethod = (ctx) => ((ctx.config.yolo || {}).merge_method) || 'merge';

// Bound to the active run of this session: the marker names it, the state agrees, and it is not stopped.
function own(ctx, init, session) {
  const state = readState(ctx, init);
  if (!state) return { error: refuse(`no /sir:yolo run for "${init}"`) };
  if (state.stopped) return { error: refuse(`the run is stopped: ${state.stopped.reason}`) };
  const m = readMarker(ctx);
  if (!session || session === true || state.session !== String(session) || !m || m.initiative !== init || m.session_id !== state.session) {
    return { error: refuse(`this session does not own the /sir:yolo ${init} run: type /sir:yolo ${init} to take it over`) };
  }
  return { state };
}

// The tracked files under sir state (the work dir, .sir/) changed in the main checkout: their text is kept and
// they are put back to HEAD, so a branch switch can go through. restore() writes the kept text back.
function carrySirState(root, workDir) {
  const names = git(root, ['diff', '--name-only', 'HEAD', '--', `${workDir || 'work'}/`, '.sir/']).out.split('\n').filter(Boolean);
  const kept = names.map((rel) => { const abs = path.join(root, rel); return { abs, rel, text: fs.existsSync(abs) ? fs.readFileSync(abs) : null }; }).filter((k) => k.text != null);
  if (kept.length) git(root, ['checkout', '-q', 'HEAD', '--', ...kept.map((k) => k.rel)]);
  return { files: kept.map((k) => k.rel), restore: () => { for (const k of kept) { fs.mkdirSync(path.dirname(k.abs), { recursive: true }); fs.writeFileSync(k.abs, k.text); } } };
}

// Merge the current feature's green PR, then put the main checkout on the default branch at the merge. Every
// check is re-read here, never taken from the caller: the build says done (a saved `sir ship ready` exit 0),
// the PR is open, from build/<slug> into the default branch, its head is the local build branch, and a fresh
// poll is green. A refusal that needs a person stops the run.
function merge(cwd, init, { session = null } = {}) {
  const ctx = work.context(cwd);
  const root = rootOf(cwd, ctx);
  const alone = require('./readiness').needsOwnCall(root, 'sir yolo merge');
  if (alone) return alone;
  const o = own(ctx, init, session);
  if (o.error) return o.error;
  const { state } = o;
  const st = status(cwd, init);
  if (st.next !== 'merge') return refuse(`nothing to merge: next is ${st.next}${st.detail ? ` (${st.detail})` : ''}`);
  const halt = (reason, extra = {}) => { stop(cwd, init, { reason: `merge ${st.slug}: ${reason}` }); return refuse(reason, { stopped: true, ...extra }); };
  // A PR that cannot be merged as built: the feature is parked and the run goes on with the rest.
  const shelve = (reason) => { const p = park(cwd, init, st.slug, { reason: `merge: ${reason}`, internal: true }); return refuse(reason, { parked: st.slug, blocked: p.blocked || [], done: !!p.done }); };
  const def = ctx.config.project.default_branch;
  const bst = build.readState(ctx, st.slug);
  const branch = bst.branch;
  const pr = bst.shipped && bst.shipped.pr;
  if (!pr) return shelve('the build has no PR recorded');
  const local = git(root, ['rev-parse', `refs/heads/${branch}`]).out;
  const ship = require('./ship');
  const p = ship.poll(root, pr);
  const info = p.info || {};
  let sha = null;
  if (!(p.notes || []).includes('merged')) {
    if (ship.keepWaiting(p)) return refuse(`PR #${pr}'s checks are still running: run sir yolo merge again`, { pending: true });
    if (p.exit !== 0) return shelve(`PR #${pr} is not ready to merge: ${(p.reasons || []).map((r) => r.detail || r.kind).join('; ') || `sir ship ready exit ${p.exit}`}`);
    if (info.headRefName && info.headRefName !== branch) return shelve(`PR #${pr} is from ${info.headRefName}, not ${branch}`);
    if (info.baseRefName && info.baseRefName !== def) return shelve(`PR #${pr} targets ${info.baseRefName}, not ${def}`);
    if (!local || info.headRefOid !== local) return shelve(`PR #${pr}'s head ${String(info.headRefOid).slice(0, 12)} is not the local ${branch} (${local.slice(0, 12)})`);
    const m = github.mergePr(root, { number: pr, sha: local, method: mergeMethod(ctx) });
    if (!m.ok) return halt(`GitHub refused the merge of PR #${pr}: ${m.error} (branch protection that requires a review stops an unattended run)`);
    sha = m.sha;
    const after = github.viewPr(root, pr);
    if (!after.pr || after.pr.state !== 'MERGED') return shelve(`PR #${pr} does not read back as merged (${after.error || (after.pr && after.pr.state)})`);
  }
  // The main checkout to the default branch, fast-forwarded to the merge. Only sir state may differ.
  const dirty = require('./gitinfo').preflight(root, { work: ctx.config.paths.work, fetch: false }).dirty_outside_sir;
  if (dirty.length) return halt(`tracked changes outside sir state in the main checkout: ${dirty.slice(0, 5).join(', ')}`);
  // A tracked sir-state file changed after ship (`sir build assume` rewrites the assumptions record) would make git
  // refuse the switch. It is the run's own record: put it back to HEAD, switch and pull, then write the newer text.
  const carried = carrySirState(root, ctx.config.paths.work);
  const co = git(root, ['checkout', '-q', def]);
  if (co.code !== 0) { carried.restore(); return halt(`could not switch to ${def}: ${co.err || co.out}`); }
  const pull = git(root, ['pull', '--ff-only', '-q', 'origin', def]);
  carried.restore();
  if (pull.code !== 0) return halt(`git pull --ff-only origin ${def} failed: ${pull.err || pull.out}`);
  if (mergeMethod(ctx) === 'merge' && git(root, ['merge-base', '--is-ancestor', local, 'HEAD']).code !== 0) return halt(`${def} does not contain ${branch} (${local.slice(0, 12)}) after the pull`);
  state.merged = { ...(state.merged || {}), [st.slug]: { pr, url: bst.shipped.url, head: local, merge_sha: sha, at: new Date().toISOString() } };
  const nextItem = openItem(state);
  if (!nextItem && !needsInit(state)) state.done = new Date().toISOString();
  writeState(ctx, init, state);
  // A checkout the sandbox half-applied exits 0 and leaves old files behind: never build the next feature on them.
  const drift = require('./gitinfo').preflight(root, { work: ctx.config.paths.work, fetch: false }).dirty_outside_sir;
  if (drift.length) return halt(`PR #${pr} merged, but the main checkout does not match ${def} after the pull: ${drift.slice(0, 5).join(', ')}. Restore those files from ${def}, then resume`);
  if (state.done) clearMarker(ctx, init);
  else writeMarker(ctx, state, nextItem ? `build/${nextItem.slug}` : null);
  return { ok: true, initiative: init, slug: st.slug, pr, url: bst.shipped.url, head: local, on: def, done: !!state.done, next: nextItem ? nextItem.slug : null };
}

// ---------------------------------------------------------------- init after the scaffold

// The scaffold merged, and its test, lint and build commands are on the default branch now. Start the next
// feature's build (so the changes ride in its PR: nothing is ever committed on the default branch), re-run init
// with what it detects (an unset check is filled), apply init's recommended extras (model routing when the
// config has none, and the native permission baseline with the OS sandbox), verify it on disk, and commit those
// files on the build branch.
function initAfterScaffold(cwd, init, { session = null, message = null } = {}) {
  const ctx = work.context(cwd);
  const root = rootOf(cwd, ctx);
  const alone = require('./readiness').needsOwnCall(root, 'sir yolo init');
  if (alone) return alone;
  const o = own(ctx, init, session);
  if (o.error) return o.error;
  const { state } = o;
  const st = status(cwd, init);
  if (st.next !== 'init') return refuse(`init is not next: next is ${st.next}${st.detail ? ` (${st.detail})` : ''}`);
  if (!st.slug) {
    state.init = { at: new Date().toISOString(), skipped: `no feature follows ${SCAFFOLD}, so there is no build branch to commit init on: run /sir:init yourself` };
    state.done = new Date().toISOString();
    writeState(ctx, init, state);
    clearMarker(ctx, init);
    return { ok: true, initiative: init, skipped: state.init.skipped, done: true };
  }
  // init failing does not stop the run: the next builds keep the checks from before the scaffold, and the report says so.
  const halt = (reason) => {
    const r = readState(ctx, init) || state;
    r.init = { at: new Date().toISOString(), failed: `init after ${SCAFFOLD}: ${reason}` };
    writeState(ctx, init, r);
    return refuse(reason, { continued: true });
  };
  const item = state.queue.find((x) => x.slug === st.slug);
  const b = build.start(cwd, item.slug, { brief: item.brief, session: state.session });
  if (!b.ok) return halt(`sir build start ${item.slug}: ${b.reason}`);
  writeMarker(ctx, state, b.branch);
  const det = require('./detect').detect(root);
  const initLib = require('./init');
  let applied;
  const about = `${require('./config').load(root, { strict: false }).config.project.name}: what it is, who it is for and what it must achieve are in \`work/initiatives/${init}/project.md\`.`;
  try { applied = initLib.apply(root, det, { about }); } catch (e) { return halt(`init apply: ${e.message}`); }
  const extras = [];
  const models = initLib.recommendModels(root);
  if (models.written) extras.push(`model routing: ${JSON.stringify(models.models)}`);
  // The native permission baseline only: an unattended run on any stack does not turn the OS sandbox on (5.18.0).
  const settings = require('./readiness').suggestSettings(root, { write: true, sandbox: false });
  if (settings.changed) extras.push(`${settings.file}: permission baseline`);
  const v = initLib.verify(root);
  if (!v.ok) return halt(`init verify: ${v.results.filter((r) => !r.ok).map((r) => r.name || r.path || JSON.stringify(r)).join(', ')}`);
  const paths = [...new Set([...applied.created, ...applied.updated, ...(models.written ? ['.sir/config.yaml'] : []), ...(settings.changed ? [settings.file] : [])])]
    .filter((p) => !p.startsWith('.sir/runs/'));
  let commit = { committed: false };
  if (paths.length) {
    const msg = message || `Re-run init after ${SCAFFOLD}: pick up its checks`;
    commit = require('./ship').commit(root, { message: msg, paths });
    if (!commit.ok) return halt(`commit on ${b.branch}: ${commit.reason}`);
  }
  const cfg = require('./config').load(root, { strict: false }).config;
  state.init = { at: new Date().toISOString(), branch: b.branch, checks: cfg.checks, extras, files: paths, commit: commit.committed ? commit.head : null };
  writeState(ctx, init, state);
  return { ok: true, initiative: init, branch: b.branch, checks: cfg.checks, extras, files: paths, commit: state.init.commit, skipped_extras: ['statusline (.claude/settings.local.json)', 'stack packs (sir pack suggest)'] };
}

module.exports = { abandon, guardHit, guardHits, status, start, stop, park, noteRetry, openItem, handTo, handBack, merge, initAfterScaffold, activeFor, runFor, typedInitiatives, queueOf, readMarker, markerPath, statePath, MARKER_TTL_MS, SCAFFOLD };
