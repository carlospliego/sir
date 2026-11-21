'use strict';
// /sir:yolo mechanics: build a whole initiative, every roadmap feature with /sir:build from its brief, merging every
// green PR. Features whose dependencies have merged build at once (5.26.0), up to `yolo.parallel`, each in its own
// feature checkout (<main>/.claude/builds/<slug>, lib/features.js), while the main checkout stays on the default
// branch. Before a PR merges it carries the default branch as it is now (`sir build sync`), so what lands was checked
// together with what merged before it.
//
// It is a thin layer over /sir:build: `sir yolo status` says what comes next from files sir already writes
// (the yolo state, each build's state, its saved `sir ship ready` result), so a compacted or restarted session
// picks up where it was. State: .sir/runs/yolo/<initiative>/state.json in the main checkout, changed only under a
// lock (several stages report at once). The marker .sir/runs/yolo-marker.json lets the policy gate allow `sir ship
// pr` for a stage's build branch and `sir yolo merge`, for the sessions it names only, while the run is active;
// `sir yolo start` writes it only when this session's transcript shows a person typed /sir:yolo <initiative>.
//
// The typing session conducts; it never builds. Each build stage runs in a fresh headless session (`sir yolo stage`,
// lib/yolo-stage.js) whose id sir picks: the run hands that feature to it for the stage (`handTo`) and takes it back
// after (`handBack`), so the marker binds the gate to each working session, and no stage re-reads the context of the
// ones before it.
//
// The run never stops for what sir can work around (5.23.0): a build that stops is resumed once in a fresh stage,
// then parked, and every feature that depends on it (all of them, for the scaffold) is skipped; the rest go on.
// A secret-guard denial blocks the action and is reported at the end, never a stop. Only what a person must act on
// halts the run: a merge GitHub refuses (branch protection), a main checkout sir cannot fast-forward to the
// default branch, or a stage session sir's hooks did not run in.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const work = require('./work');
const repo = require('./repo');
const plan = require('./plan');
const build = require('./build');
const github = require('./github');
const features = require('./features');

const MARKER_TTL_MS = 12 * 60 * 60 * 1000;
const SCAFFOLD = 'scaffold';
const PARALLEL_DEFAULT = 2;
const PARALLEL_MAX = 4;
const refuse = (reason, extra = {}) => ({ ok: false, reason, ...extra });

function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

// The run is the repository's: its state and marker are in the main checkout, wherever the caller runs (a stage
// session works in a feature checkout).
function mainCtx(cwd) { return work.context(repo.repoMain(cwd) || cwd); }
const rootOf = (cwd, ctx) => repo.repoMain(cwd) || ctx.root;
const statePath = (ctx, init) => path.join(ctx.runs, 'yolo', init, 'state.json');
const markerPath = (ctx) => path.join(ctx.runs, 'yolo-marker.json');
const posix = (p) => p.split(path.sep).join('/');

function readState(ctx, init) {
  try { return JSON.parse(fs.readFileSync(statePath(ctx, init), 'utf8')); } catch { return null; }
}

// Written whole and renamed into place, so a reader never sees half a state.
function writeState(ctx, init, state) {
  const f = statePath(ctx, init);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n');
  fs.renameSync(tmp, f);
  return state;
}

// Change the state under the run's lock: several stage processes and the conductor write it at once. `fn` changes
// the state it is given (or returns false to write nothing); the marker is rewritten from the result.
function mutate(ctx, init, fn, { marker = true } = {}) {
  return require('./todo').withLock(path.join(ctx.runs, 'locks', `yolo-${init}.lock`), () => {
    const state = readState(ctx, init);
    if (!state) return null;
    const r = fn(state);
    if (r === false) return state;
    writeState(ctx, init, state);
    if (marker && !state.stopped && !state.done) writeMarker(ctx, state);
    else if (state.stopped || state.done) clearMarker(ctx, init);
    return state;
  }, { waitMs: 60000 });
}

function readMarker(ctx) {
  try { return JSON.parse(fs.readFileSync(markerPath(ctx), 'utf8')); } catch { return null; }
}

// The conductor's session, and each stage session with the feature and build branch it holds.
function writeMarker(ctx, state) {
  const stages = {};
  for (const [slug, s] of Object.entries(state.stages || {})) stages[s.session] = { slug, branch: `build/${slug}` };
  const lead = openItem(state);
  const rec = {
    skill: 'yolo', initiative: state.initiative, session_id: state.session, branch: lead ? `build/${lead.slug}` : null, stages,
    set_at: new Date().toISOString(), expires: new Date(Date.now() + MARKER_TTL_MS).toISOString(),
  };
  fs.mkdirSync(ctx.runs, { recursive: true });
  const f = markerPath(ctx);
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(rec, null, 2) + '\n');
  fs.renameSync(`${f}.tmp`, f);
  return rec;
}

function clearMarker(ctx, init) {
  const m = readMarker(ctx);
  if (m && (!init || m.initiative === init)) { try { fs.unlinkSync(markerPath(ctx)); } catch { /* gone */ } }
}

// How many features may build at once: yolo.parallel (1 to 4, default 2).
function widthOf(ctx) {
  const n = (ctx.config.yolo || {}).parallel;
  return Number.isInteger(n) ? Math.min(PARALLEL_MAX, Math.max(1, n)) : PARALLEL_DEFAULT;
}

// ---------------------------------------------------------------- the queue

// Every roadmap feature in phase order, with its brief and the features it waits for: those of the phases its
// Depends on column names, or every earlier phase's when the roadmap has no such column. Errors name what is missing.
function queueOf(ctx, init) {
  const dir = path.join(ctx.workDir, 'initiatives', init);
  const roadmap = path.join(dir, 'roadmap.md');
  if (!fs.existsSync(roadmap)) return { error: `no initiative "${init}": ${posix(path.relative(ctx.root, roadmap))} is missing (create it with /sir:plan initiative ${init})` };
  const phases = plan.parseRoadmap(fs.readFileSync(roadmap, 'utf8'));
  if (!phases || !phases.length) return { error: `work/initiatives/${init}/roadmap.md has no phase table with features` };
  const queue = [];
  const missing = [];
  const byPhase = new Map(phases.map((p) => [p.phase, p]));
  const earlier = [];
  for (const ph of phases) {
    const deps = ph.has_deps === false ? [...earlier] : (ph.deps || []).flatMap((d) => (byPhase.get(d) || { features: [] }).features);
    for (const slug of ph.features) {
      const brief = posix(path.relative(ctx.root, path.join(ctx.workDir, 'briefs', `${slug}.md`)));
      if (!plan.SLUG_RE.test(slug)) return { error: `roadmap feature "${slug}" is not a kebab-case slug` };
      if (!fs.existsSync(path.join(ctx.root, brief))) missing.push(brief);
      queue.push({ slug, phase: ph.phase, brief, deps });
    }
    earlier.push(...ph.features);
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

// ---------------------------------------------------------------- where a feature builds

// A feature that began before 5.26.0 builds in the main checkout (its build state is there, and the main checkout
// is on its branch): it finishes there, alone. Every other feature builds in its own feature checkout.
function legacyOf(ctx, main, state) {
  const cur = repo.currentBranch(main);
  if (!cur || !cur.startsWith('build/')) return null;
  const slug = cur.slice('build/'.length);
  if (!state.queue.some((q) => q.slug === slug) || (state.merged || {})[slug]) return null;
  return build.readState(ctx, slug) ? slug : null;
}

// Where `slug` builds: {root, ctx, feature} for its feature checkout, or for the main checkout (a legacy build),
// or null when it has not started in either.
function checkoutFor(main, slug) {
  const f = features.list(main)[slug];
  if (f) { try { return { root: f, ctx: work.context(f), feature: true }; } catch { /* not a sir checkout */ } }
  const ctx = work.context(main);
  if (build.readState(ctx, slug)) return { root: main, ctx, feature: false };
  return null;
}

// ---------------------------------------------------------------- status

// Read-only: what the run does next. `actions` is everything the conductor can do now, merges first, then up to
// `slots` builds: {kind: merge|build, slug, detail, brief, started, recover}. `next` is the first action's kind,
// `wait` while only stages in flight remain, `done` or `stopped`.
function status(cwd, init) {
  const ctx = mainCtx(cwd);
  if (!plan.SLUG_RE.test(String(init))) return refuse(`initiative must be lowercase kebab-case (got "${init}")`);
  const state = readState(ctx, init);
  if (!state) return refuse(`no /sir:yolo run for "${init}": type /sir:yolo ${init} to start one`);
  const main = rootOf(cwd, ctx);
  const merged = state.merged || {};
  const stages = state.stages || {};
  const hasScaffold = state.queue.some((q) => q.slug === SCAFFOLD);
  const legacy = legacyOf(ctx, main, state);
  const rows = [];
  const merges = [];
  const builds = [];
  const out = outOf(state);
  for (const item of state.queue) {
    const row = { slug: item.slug, phase: item.phase, brief: item.brief, state: 'pending' };
    rows.push(row);
    if (merged[item.slug]) { row.state = 'merged'; row.pr = merged[item.slug].pr; continue; }
    if (out.has(item.slug)) { Object.assign(row, out.get(item.slug)); continue; }
    const waiting = [...(item.deps || []), ...(hasScaffold && item.slug !== SCAFFOLD ? [SCAFFOLD] : [])].filter((d) => !merged[d] && d !== item.slug);
    if (waiting.length) { row.state = 'waiting'; row.waiting_on = [...new Set(waiting)]; continue; }
    if (legacy && item.slug !== legacy) { row.state = 'waiting'; row.waiting_on = [legacy]; row.why = `${legacy} builds in the main checkout (it began before features built at once): the rest wait for it to merge`; continue; }
    if (stages[item.slug]) { row.state = 'running'; row.session = stages[item.slug].session; row.since = stages[item.slug].at; continue; }
    const co = checkoutFor(main, item.slug);
    const bst = co ? build.readState(co.ctx, item.slug) : null;
    const base = { slug: item.slug, brief: item.brief, started: !!bst, phase: item.phase };
    if (!bst) { row.state = 'ready'; builds.push({ kind: 'build', ...base, detail: `start ${item.slug} from ${item.brief}` }); continue; }
    const bs = build.status(co.root, item.slug);
    if (!bs.ok) {
      row.state = 'stopped';
      builds.push({ kind: 'build', ...base, detail: `recover ${item.slug}: ${bs.reason || 'build status failed'}`, recover: recoverOf(state, item.slug, bs.reason || 'build status failed') });
      continue;
    }
    // A stopped build is not a run stop: sir yolo stage resumes it once in a fresh session, then parks it.
    if (bs.next === 'stopped') { row.state = 'stopped'; builds.push({ kind: 'build', ...base, detail: `recover ${item.slug}: it stopped: ${bs.detail}`, recover: recoverOf(state, item.slug, String(bs.detail || 'stopped')) }); continue; }
    if (bs.next === 'done') { row.state = 'green'; row.pr = bs.shipped && bs.shipped.pr; merges.push({ kind: 'merge', ...base, pr: row.pr, detail: `${item.slug}: PR #${row.pr} is green` }); continue; }
    row.state = 'building';
    builds.push({ kind: 'build', ...base, detail: `resume ${item.slug} at ${bs.next}${bs.detail ? ` (${bs.detail})` : ''}` });
  }
  const running = Object.keys(stages).length;
  const width = legacy ? 1 : widthOf(ctx);
  const slots = Math.max(0, width - running);
  const actions = [...merges, ...builds.slice(0, slots)];
  let next = actions.length ? actions[0].kind : running ? 'wait' : 'done';
  let detail = actions.length ? actions[0].detail : running ? `${running} stage(s) running: ${Object.keys(stages).join(', ')}` : null;
  if (!actions.length && !running && rows.some((r) => r.state === 'waiting')) { next = 'done'; detail = 'nothing left can build: every remaining feature waits on one that is parked or blocked'; }
  if (state.stopped) { next = 'stopped'; detail = state.stopped.reason; }
  const first = actions[0] || null;
  return {
    ok: true, initiative: init, next, detail, actions, slots, width,
    in_flight: Object.entries(stages).map(([slug, s]) => ({ slug, session: s.session, since: s.at })),
    slug: first ? first.slug : null, brief: first ? first.brief : null, started: !!(first && first.started),
    ...(first && first.recover ? { recover: first.recover } : {}),
    ...(legacy ? { legacy } : {}),
    queue: rows, merged: Object.keys(merged).length, total: state.queue.length,
    parked: rows.filter((r) => r.state === 'parked').map((r) => ({ slug: r.slug, reason: r.reason })),
    blocked: rows.filter((r) => r.state === 'blocked').map((r) => ({ slug: r.slug, by: r.blocked_by })),
    guard_denials: guardHits(ctx, state),
    init: state.init || null, stopped: state.stopped || null, session: state.session,
  };
}

function recoverOf(state, slug, reason) {
  const r = (state.retries || {})[slug];
  return { reason, budget: /^budget exceeded/.test(reason), retries: r && r.reason === reason ? r.n : 0, total: (r || {}).total || 0 };
}

// The run's denials of a rule that guards secrets, since it started: the action was blocked, the run went on, and the
// end-of-run report lists them for a person to read. From the gate's decision logs (the main checkout's, which a
// merged feature's are folded into, and each feature checkout's), deterministic.
function guardHit(ctx, state) { return guardHits(ctx, state)[0] || null; }
function guardHits(ctx, state) {
  const hits = [];
  if (!state || !state.session) return hits;
  const since = Date.parse(state.started) || 0;
  const stop = require('./policy').YOLO_STOP_RULES;
  // The run moves to a new session every stage (sir yolo stage): a denial in any of them counts.
  const sessions = new Set([state.session, ...(state.stage_sessions || [])]);
  const dirs = [ctx.runs, ...Object.values((() => { try { return features.list(ctx.root); } catch { return {}; } })()).map((r) => path.join(r, '.sir', 'runs'))];
  const seen = new Set();
  for (const dir of dirs) {
    for (const f of ['policy-decisions.jsonl.1', 'policy-decisions.jsonl']) {
      let text = '';
      try { text = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { continue; }
      for (const line of text.split('\n')) {
        if (!line || !line.includes('"deny"') || seen.has(line)) continue;
        seen.add(line);
        let r;
        try { r = JSON.parse(line); } catch { continue; }
        if (r.decision === 'deny' && sessions.has(r.session) && stop.includes(r.rule) && Date.parse(r.ts) >= since) {
          hits.push({ rule: r.rule, at: r.ts, session: r.session, what: String(r.input || r.summary || r.message || '').slice(0, 160) });
        }
      }
    }
  }
  return hits.sort((a, b) => (a.at < b.at ? -1 : 1));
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

// Every feature still to build, in queue order.
function openItems(state) {
  const out = outOf(state);
  return state.queue.filter((q) => !(state.merged || {})[q.slug] && !out.has(q.slug));
}

// The run is over once nothing is left to build and no stage is out: done (the caller writes it under the lock).
function finishIfDone(state) {
  if (state.done || state.stopped || openItem(state) || Object.keys(state.stages || {}).length) return false;
  state.done = new Date().toISOString();
  return true;
}

// Before 5.26.0 init re-ran as a step of its own after the scaffold merged; each feature's build start now applies
// it in its own checkout (initInCheckout), so the run never waits for it.
function needsInit() { return false; }

// A lightweight check for the Stop hook and `sir task amend`: is a run active for this session, the conductor or
// one of its stage sessions? It reads state files only, never git or gh. `slug` is the stage's feature, or the
// conductor's first open one; `stage_active` is true for a stage session, or for a conductor with stages out.
function activeFor(cwd, session) {
  let ctx;
  try { ctx = mainCtx(cwd); } catch { return null; }
  const m = readMarker(ctx);
  if (!m || !m.initiative || !session) return null;
  const stage = (m.stages || {})[session];
  if (m.session_id !== session && !stage) return null;
  const state = readState(ctx, m.initiative);
  if (!state || state.stopped || state.done) return null;
  const merged = state.merged || {};
  if (stage) {
    const held = (state.stages || {})[stage.slug];
    if (!held || held.session !== session) return null;
    return { initiative: m.initiative, slug: stage.slug, merged: Object.keys(merged).length, total: state.queue.length, stage_active: true, stage: true };
  }
  if (state.session !== session) return null;
  const item = openItem(state);
  if (!item) return null;
  const out = Object.keys(state.stages || {});
  return { initiative: m.initiative, slug: item.slug, merged: Object.keys(merged).length, total: state.queue.length, stage_active: out.length ? out : null };
}

// For `sir build status`: the initiative an active run builds `slug` for, or null. A build under /sir:yolo
// asks no question round: plan takes its own recommendations.
function runFor(ctx, slug) {
  let mctx = ctx;
  try { mctx = mainCtx(ctx.root); } catch { /* the caller's */ }
  const m = readMarker(mctx);
  if (!m || !m.initiative) return null;
  const state = readState(mctx, m.initiative);
  if (!state || state.stopped || state.done) return null;
  return state.queue.some((q) => q.slug === slug) ? m.initiative : null;
}

// ---------------------------------------------------------------- abandon

// Undo a run, from the owner's terminal (the gate refuses it from Claude [owner-only]): every build branch of its
// queue, the feature checkouts, the task worktrees, branches and run state of each build's imported tasks, the build
// and run state, the marker, and each build's review runs with the ledger rows they added. --reset also puts the
// default branch back at the commit the run started from, but only when nothing merged: a merged PR is on the forge,
// and is reverted there. The trace and policy decision logs are history and stay.
function abandon(cwd, init, { reset = false } = {}) {
  const ctx = mainCtx(cwd);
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
  const removed = { branches: [], worktrees: [], tasks: [], builds: [], reviews: [], ledger_rows: 0, checkouts: [] };
  if (repo.currentBranch(root) !== def) {
    const co = git(root, ['checkout', '-q', def]);
    if (co.code !== 0) return refuse(`could not switch to ${def}: ${co.err || co.out}`);
  }
  const rm = (p) => { try { fs.rmSync(p, { recursive: true, force: true }); return true; } catch { return false; } };
  const have = features.list(root);
  for (const slug of builds) {
    // A feature checkout holds its own runs dir: read its task state there before it goes.
    const runsDirs = [ctx.runs, ...(have[slug] ? [path.join(have[slug], '.sir', 'runs')] : [])];
    const br = `build/${slug}`;
    const exists = git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${br}`]).code === 0;
    const tasksOf = [];
    if (exists) {
      let tj = null;
      try { tj = JSON.parse(git(root, ['show', `${br}:${posix(path.relative(root, path.join(ctx.workDir, 'specs', slug, 'tasks.json')))}`]).out); } catch { /* no plan yet */ }
      tasksOf.push(...((tj && tj.tasks) || []).map((t) => t.imported_as).filter(Boolean));
    }
    for (const id of tasksOf) {
      for (const runs of runsDirs) {
        const tdir = path.join(runs, 'tasks', id);
        let ts = null;
        try { ts = JSON.parse(fs.readFileSync(path.join(tdir, 'state.json'), 'utf8')); } catch { continue; }
        if (ts.worktree && fs.existsSync(ts.worktree)) { git(root, ['worktree', 'remove', '--force', ts.worktree]); removed.worktrees.push(posix(path.relative(root, ts.worktree))); }
        if (ts.branch && git(root, ['branch', '-D', ts.branch]).code === 0) removed.branches.push(ts.branch);
        if (rm(tdir)) removed.tasks.push(id);
      }
    }
    if (have[slug]) { features.remove(root, slug, { foldRuns: false }); removed.checkouts.push(posix(path.relative(root, have[slug]))); }
    if (exists && git(root, ['branch', '-D', br]).code === 0) removed.branches.push(br);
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
  const ctx = mainCtx(cwd);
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
    if (other && !other.stopped && !other.done) return refuse(`another /sir:yolo run (${d}) is active: finish it with /sir:yolo ${d}, or the owner stops it in their own terminal (sir yolo stop ${d} --reason "…")`);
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

  const steps = [];
  const existing = readState(ctx, init);
  if (!existing) {
    writeState(ctx, init, { initiative: init, session, started: new Date().toISOString(), base: (git(root, ['rev-parse', '--verify', '--quiet', def]).out || '').trim() || null, queue: q.queue, merged: {}, init: null, stopped: null, done: null, stages: {}, stage_sessions: [] });
    steps.push(`queued ${q.queue.length} feature(s) from work/initiatives/${init}/roadmap.md`);
  }
  const state = mutate(ctx, init, (s) => {
    if (!existing) return;
    // Queue edits since the last run (a feature added to the roadmap) are taken; merged features stay merged.
    s.queue = q.queue;
    if (s.session !== session) steps.push(`moved the run from session ${s.session} to ${session}`);
    for (const [slug, st] of Object.entries(s.stages || {})) steps.push(`dropped the hand-off of ${slug} to stage session ${st.session}, which did not hand it back`);
    if (s.stage_active) steps.push(`dropped the hand-off to stage session ${s.stage_active}, which did not hand the run back`);
    s.session = session;
    s.stages = {};
    delete s.stage_active;
    delete s.conductor;
    if (s.stopped) { steps.push(`cleared the stop: ${s.stopped.reason}`); s.stopped = null; }
    s.done = null;
    // A person typing /sir:yolo again gives every parked feature, and the ones it blocked, a fresh start.
    for (const [slug, p] of Object.entries(s.parked || {})) steps.push(`unparked ${slug}: ${p.reason}`);
    s.parked = {};
    s.retries = {};
  });
  // Every stopped build of the run is resumed: the next stage of each picks it up.
  for (const item of openItems(state)) {
    const co = checkoutFor(root, item.slug);
    const bst = co ? build.readState(co.ctx, item.slug) : null;
    if (bst && bst.stopped) { build.resume(co.root, item.slug); steps.push(`resumed build ${item.slug}: ${bst.stopped.reason}`); }
  }
  const st = status(cwd, init);
  const warnings = [];
  try { if (require('./policy').load(root).mode !== 'enforce') warnings.push('the policy is in warn mode: outward actions are logged, not stopped'); } catch { /* advisory */ }
  return { ok: true, resumed: !!existing, initiative: init, steps, next: st.next, detail: st.detail, actions: st.actions, queue: st.queue, ...(warnings.length ? { warnings } : {}) };
}

// ---------------------------------------------------------------- stop

function stop(cwd, init, { reason }) {
  const ctx = mainCtx(cwd);
  if (!readState(ctx, init)) return refuse(`no /sir:yolo run for "${init}"`);
  if (!reason || reason === true) return refuse('--reason is required');
  const state = mutate(ctx, init, (s) => { s.stopped = { reason: String(reason), at: new Date().toISOString() }; });
  return { ok: true, initiative: init, stopped: state.stopped };
}

// Park a feature: the run goes on without it and every feature that depends on it, and the end-of-run report says
// why. Called by sir yolo stage (a build that stopped again after its retry, a stage session that failed twice), by
// sir yolo merge (a PR that cannot be merged as built), and by the conductor on no progress.
function park(cwd, init, slug, { reason, session = null, internal = false }) {
  const ctx = mainCtx(cwd);
  let state = readState(ctx, init);
  if (!internal) { const o = own(ctx, init, session); if (o.error) return o.error; state = o.state; }
  if (!state) return refuse(`no /sir:yolo run for "${init}"`);
  if (!reason || reason === true) return refuse('--reason is required');
  if (!slug || slug === true) slug = (openItem(state) || {}).slug;
  if (!state.queue.some((q) => q.slug === slug)) return refuse(`${slug} is not a feature of ${init}`);
  if ((state.merged || {})[slug]) return refuse(`${slug} is already merged`);
  let done = false;
  state = mutate(ctx, init, (s) => {
    s.parked = { ...(s.parked || {}), [slug]: { reason: String(reason), at: new Date().toISOString() } };
    done = finishIfDone(s);
  });
  const blocked = [...outOf(state)].filter(([, v]) => v.state === 'blocked').map(([k]) => k);
  return { ok: true, initiative: init, parked: slug, reason: String(reason), blocked, done };
}

// Count one more recovery of a feature; returns the new count. 'stop': a retry of a build that stopped, counted per
// stop reason (a build that gets past one stop and meets another gets a retry for that one too). 'stage_failure': a
// stage session that failed; 'stage_ok' clears that count, so only failures in a row park a feature.
function noteRetry(cwd, init, slug, kind = 'stop', reason = null) {
  const ctx = mainCtx(cwd);
  if (!readState(ctx, init)) return 0;
  let n = 0;
  mutate(ctx, init, (state) => {
    if (kind === 'stop') {
      const prev = (state.retries || {})[slug];
      n = prev && prev.reason === reason ? prev.n + 1 : 1;
      state.retries = { ...(state.retries || {}), [slug]: { n, reason, total: ((prev && prev.total) || 0) + 1 } };
    } else if (kind === 'stage_ok') {
      if (!(state.stage_failures || {})[slug]) return false;
      delete state.stage_failures[slug];
    } else {
      n = ((state.stage_failures || {})[slug] || 0) + 1;
      state.stage_failures = { ...(state.stage_failures || {}), [slug]: n };
    }
    return undefined;
  });
  return n;
}

// Hand feature `slug` from the conducting session to the stage session about to start (its id chosen by sir yolo
// stage), so the marker binds the gate's yolo exemptions and secret guard to it for the stage. Only the session that
// owns the run; one stage per feature, and no more than yolo.parallel at once.
function handTo(cwd, init, session, { conductor, slug = null }) {
  const ctx = mainCtx(cwd);
  const o = own(ctx, init, conductor);
  if (o.error) return o.error;
  if (!slug) slug = (status(cwd, init).actions || []).filter((a) => a.kind === 'build').map((a) => a.slug)[0] || null;
  if (!slug) return refuse('no feature is ready to build');
  const st0 = status(cwd, init);
  const running = (st0.in_flight || []).find((x) => x.slug === slug);
  if (running) return refuse(`a stage of ${slug} is already running in session ${running.session}`);
  if (!(st0.actions || []).some((a) => a.kind === 'build' && a.slug === slug)) {
    const row = (st0.queue || []).find((q) => q.slug === slug);
    return refuse(`${slug} is not ready to build${row ? ` (${row.state}${row.waiting_on ? `: waits for ${row.waiting_on.join(', ')}` : ''})` : ''}`);
  }
  let refused = null;
  mutate(ctx, init, (state) => {
    const stages = state.stages || {};
    if (stages[slug]) { refused = refuse(`a stage of ${slug} is already running in session ${stages[slug].session}`); return false; }
    const width = legacyOf(ctx, rootOf(cwd, ctx), state) ? 1 : widthOf(ctx);
    if (Object.keys(stages).length >= width) { refused = refuse(`${Object.keys(stages).length} stage(s) are running (${Object.keys(stages).join(', ')}): yolo.parallel is ${width}`); return false; }
    state.stages = { ...stages, [slug]: { session: String(session), at: new Date().toISOString() } };
    state.stage_sessions = [...(state.stage_sessions || []), String(session)];
    return undefined;
  });
  if (refused) return refused;
  return { ok: true, session: String(session), slug };
}

// The stage session ended: its feature goes back to the conductor. A run stopped meanwhile stays stopped.
function handBack(cwd, init, session) {
  const ctx = mainCtx(cwd);
  let found = null;
  mutate(ctx, init, (state) => {
    for (const [slug, s] of Object.entries(state.stages || {})) if (s.session === String(session)) found = slug;
    if (!found) return false;
    delete state.stages[found];
    // A feature parked while its stage held it may have been the last one.
    finishIfDone(state);
    return undefined;
  });
  if (!found) return refuse(`session ${session} does not hold a feature of the /sir:yolo ${init} run`);
  return { ok: true, slug: found };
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

// Merge a green feature's PR (`feature`, or the first green one), then fast-forward the main checkout's default
// branch. Every check is re-read here, never taken from the caller: the build says done (a saved `sir ship ready`
// exit 0), the PR is open, from build/<slug> into the default branch, its head is the local build branch, and a fresh
// poll is green. A branch that does not hold the default branch as origin has it now (another feature merged
// first) carries it first (`sir build sync`): a clean update is pushed and CI runs again (pending); one that needs a
// session goes back to the build. A refusal that needs a person stops the run.
// With `wait`, checks still running are polled every `intervalSec` for up to `timeoutSec` (so the conductor makes one
// call per merge, not one per poll).
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function merge(cwd, init, { session = null, feature = null, wait = false, timeoutSec = 540, intervalSec = 30 } = {}) {
  const ctx = mainCtx(cwd);
  const main = rootOf(cwd, ctx);
  const alone = require('./readiness').needsOwnCall(main, 'sir yolo merge');
  if (alone) return alone;
  const o = own(ctx, init, session);
  if (o.error) return o.error;
  const st = status(cwd, init);
  const act = (st.actions || []).find((a) => a.kind === 'merge' && (!feature || a.slug === feature));
  if (!act) return refuse(`nothing to merge${feature ? ` for ${feature}` : ''}: next is ${st.next}${st.detail ? ` (${st.detail})` : ''}`);
  const slug = act.slug;
  const halt = (reason, extra = {}) => { stop(cwd, init, { reason: `merge ${slug}: ${reason}` }); return refuse(reason, { stopped: true, slug, ...extra }); };
  // A PR that cannot be merged as built: the feature is parked and the run goes on with the rest.
  const shelve = (reason) => { const p = park(cwd, init, slug, { reason: `merge: ${reason}`, internal: true }); return refuse(reason, { slug, parked: slug, blocked: p.blocked || [], done: !!p.done }); };
  const def = ctx.config.project.default_branch;
  const co = checkoutFor(main, slug);
  if (!co) return shelve('the build has no state');
  const root = co.root;
  const bst = build.readState(co.ctx, slug);
  const branch = bst.branch;
  const pr = bst.shipped && bst.shipped.pr;
  if (!pr) return shelve('the build has no PR recorded');
  const ship = require('./ship');
  // Up to date with the default branch first: what merges was checked with every feature merged before it.
  if (co.feature) {
    const sy = build.sync(root, slug, { push: true });
    if (!sy.ok) return refuse(`${slug} could not take ${def}: ${sy.reason}`, { slug, resync: true, build: 'the next stage of this feature resolves it' });
    if (sy.merged) return refuse(`${slug} took ${def} (${sy.summary}) and pushed it: CI runs again, then sir yolo merge`, { slug, pending: true, synced: true });
  }
  const local = git(root, ['rev-parse', `refs/heads/${branch}`]).out;
  let p = ship.poll(root, pr);
  const until = Date.now() + timeoutSec * 1000;
  while (wait && ship.keepWaiting(p) && !(p.notes || []).includes('merged') && Date.now() + intervalSec * 1000 < until) { sleep(intervalSec * 1000); p = ship.poll(root, pr); }
  const info = p.info || {};
  let sha = null;
  if (!(p.notes || []).includes('merged')) {
    if (ship.keepWaiting(p)) return refuse(`PR #${pr}'s checks are still running: run sir yolo merge again`, { slug, pending: true });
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
  const dirty = require('./gitinfo').preflight(main, { work: ctx.config.paths.work, fetch: false }).dirty_outside_sir;
  if (dirty.length) return halt(`tracked changes outside sir state in the main checkout: ${dirty.slice(0, 5).join(', ')}`);
  // A tracked sir-state file changed after ship (`sir build assume` rewrites the assumptions record) would make git
  // refuse the switch. It is the run's own record: put it back to HEAD, switch and pull, then write the newer text.
  const carried = carrySirState(main, ctx.config.paths.work);
  if (repo.currentBranch(main) !== def) {
    const sw = git(main, ['checkout', '-q', def]);
    if (sw.code !== 0) { carried.restore(); return halt(`could not switch to ${def}: ${sw.err || sw.out}`); }
  }
  const pull = git(main, ['pull', '--ff-only', '-q', 'origin', def]);
  carried.restore();
  if (pull.code !== 0) return halt(`git pull --ff-only origin ${def} failed: ${pull.err || pull.out}`);
  if (mergeMethod(ctx) === 'merge' && git(main, ['merge-base', '--is-ancestor', local, 'HEAD']).code !== 0) return halt(`${def} does not contain ${branch} (${local.slice(0, 12)}) after the pull`);
  // A checkout the sandbox half-applied exits 0 and leaves old files behind: never build the next feature on them.
  const drift = require('./gitinfo').preflight(main, { work: ctx.config.paths.work, fetch: false }).dirty_outside_sir;
  // The feature's records join the main checkout's, and its checkout goes.
  let removed = null;
  if (co.feature) removed = features.remove(main, slug);
  const state = mutate(ctx, init, (s) => {
    s.merged = { ...(s.merged || {}), [slug]: { pr, url: bst.shipped.url, head: local, merge_sha: sha, at: new Date().toISOString() } };
    finishIfDone(s);
  });
  if (drift.length) return halt(`PR #${pr} merged, but the main checkout does not match ${def} after the pull: ${drift.slice(0, 5).join(', ')}. Restore those files from ${def}, then resume`);
  const after = status(cwd, init);
  return { ok: true, initiative: init, slug, pr, url: bst.shipped.url, head: local, on: def, done: !!state.done, next: after.next, actions: after.actions, ...(removed && removed.removed ? { checkout_removed: true } : {}) };
}

// ---------------------------------------------------------------- init in each feature's checkout

// The scaffold merged, and its test, lint and build commands are on the default branch. Every feature after it
// re-runs init in its own checkout when its build starts, so its PR carries what init detects (an unset check is
// filled), the recommended model routing and the native permission baseline: never committed on the default branch,
// and the same in every checkout cut from the same commit, so two PRs carrying it merge cleanly. Called by sir build
// start under a run; a failure is recorded and the build goes on with the checks from before.
function initInCheckout(root, slug) {
  let mctx;
  try { mctx = mainCtx(root); } catch { return null; }
  const m = readMarker(mctx);
  if (!m || !m.initiative) return null;
  const state = readState(mctx, m.initiative);
  if (!state || state.stopped || state.done || !(state.merged || {})[SCAFFOLD] || slug === SCAFFOLD) return null;
  if (!state.queue.some((q) => q.slug === slug)) return null;
  const init = m.initiative;
  const record = (fields) => mutate(mctx, init, (s) => { s.init = { ...(s.init || {}), at: new Date().toISOString(), ...fields, branches: [...new Set([...((s.init || {}).branches || []), `build/${slug}`])] }; });
  const fail = (reason) => { record({ failed: `init after ${SCAFFOLD} on build/${slug}: ${reason}` }); return { ok: false, reason }; };
  const det = require('./detect').detect(root);
  const initLib = require('./init');
  let applied;
  const about = `${require('./config').load(root, { strict: false }).config.project.name}: what it is, who it is for and what it must achieve are in \`work/initiatives/${init}/project.md\`.`;
  try { applied = initLib.apply(root, det, { about }); } catch (e) { return fail(`init apply: ${e.message}`); }
  const extras = [];
  const models = initLib.recommendModels(root);
  if (models.written) extras.push(`model routing: ${JSON.stringify(models.models)}`);
  // The native permission baseline only: an unattended run on any stack does not turn the OS sandbox on (5.18.0).
  const settings = require('./readiness').suggestSettings(root, { write: true, sandbox: false });
  if (settings.changed) extras.push(`${settings.file}: permission baseline`);
  const v = initLib.verify(root);
  if (!v.ok) return fail(`init verify: ${v.results.filter((r) => !r.ok).map((r) => r.name || r.path || JSON.stringify(r)).join(', ')}`);
  const paths = [...new Set([...applied.created, ...applied.updated, ...(models.written ? ['.sir/config.yaml'] : []), ...(settings.changed ? [settings.file] : [])])]
    .filter((p) => !p.startsWith('.sir/runs/'));
  let commit = { committed: false };
  if (paths.length) {
    commit = require('./ship').commit(root, { message: `Re-run init after ${SCAFFOLD}: pick up its checks`, paths });
    if (!commit.ok) return fail(`commit on build/${slug}: ${commit.reason}`);
  }
  const cfg = require('./config').load(root, { strict: false }).config;
  record({ failed: null, checks: cfg.checks, extras, files: paths, commit: commit.committed ? commit.head : null, branch: `build/${slug}` });
  return { ok: true, checks: cfg.checks, extras, files: paths, commit: commit.committed ? commit.head : null };
}

// `sir yolo init` before 5.26.0 ran init as a step of its own; it is part of each feature's build start now.
function initAfterScaffold() {
  return { ok: true, note: 'init re-runs in each feature\'s checkout when its build starts (sir build start); there is no separate step: run sir yolo status' };
}

module.exports = {
  abandon, guardHit, guardHits, status, start, stop, park, noteRetry, openItem, openItems, handTo, handBack, merge, initAfterScaffold, initInCheckout,
  activeFor, runFor, typedInitiatives, queueOf, readMarker, markerPath, statePath, mainCtx, checkoutFor, widthOf, needsInit,
  MARKER_TTL_MS, SCAFFOLD, PARALLEL_DEFAULT,
};
