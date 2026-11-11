'use strict';
// /sir:build: a thin conductor over plan, do, review, fix and ship. It works out the next stage from files
// sir already writes; the few facts of its own live in .sir/runs/build/<slug>/state.json (machine state,
// never committed). Assumptions the build made go in work/specs/<slug>/assumptions.md (committed).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const repo = require('./repo');
const work = require('./work');
const plan = require('./plan');
const ccversion = require('./ccversion');
const readiness = require('./readiness');
const gitinfo = require('./gitinfo');
const receipt = require('./receipt');

// Every value `status().next` can take, in the order status checks them.
const NEXT = ['stopped', 'plan', 'do', 'review', 'fix', 'ship', 'ready', 'done'];
const SEV = ['info', 'low', 'medium', 'high', 'critical'];
const ASSUMPTION_FIELDS = ['stage', 'question', 'answer', 'why'];

function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout || ''}`.trim(), err: `${r.stderr || ''}`.trim() };
}

const refuse = (reason, extra = {}) => ({ ok: false, reason, ...extra });
const posix = (p) => p.split(path.sep).join('/');
const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };

function rootOf(cwd, ctx) { return repo.mainRoot(cwd) || ctx.root; }

function statePath(ctx, slug) { return path.join(ctx.runs, 'build', slug, 'state.json'); }

function readState(ctx, slug) {
  try { return JSON.parse(fs.readFileSync(statePath(ctx, slug), 'utf8')); } catch { return null; }
}

function writeState(ctx, slug, state) {
  const f = statePath(ctx, slug);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(state, null, 2) + '\n');
  return state;
}

// The build whose branch is `branch`, or null (used by the ship PR body).
function forBranch(ctx, branch) {
  const d = path.join(ctx.runs, 'build');
  if (!branch || !fs.existsSync(d)) return null;
  for (const slug of fs.readdirSync(d).sort()) {
    const st = readState(ctx, slug);
    if (st && st.branch === branch) return st;
  }
  return null;
}

// Load the context and an existing build's state, or a refusal.
function open(cwd, slug) {
  const ctx = work.context(cwd);
  if (!plan.SLUG_RE.test(String(slug))) return { error: refuse(`slug must be lowercase kebab-case (got "${slug}")`) };
  const state = readState(ctx, slug);
  if (!state) return { error: refuse(`no build "${slug}": run sir build start ${slug} --brief <path> first`) };
  return { ctx, root: rootOf(cwd, ctx), state };
}

const MAX_PARALLEL = 4;

function buildConfig(ctx) {
  const b = ctx.config.build || {};
  const parallel = Number.isInteger(b.parallel) ? Math.min(MAX_PARALLEL, Math.max(1, b.parallel)) : 1;
  return { fix_min: b.fix_min || 'medium', budget: b.budget || {}, parallel };
}

// The worktree (other than the main checkout) that has `branch` checked out, or null.
function checkedOutElsewhere(root, branch) {
  for (const block of git(root, ['worktree', 'list', '--porcelain']).out.split('\n\n')) {
    const wt = (/^worktree (.+)$/m.exec(block) || [])[1];
    const br = (/^branch refs\/heads\/(.+)$/m.exec(block) || [])[1];
    if (wt && br === branch && real(wt) !== real(root)) return wt;
  }
  return null;
}

function dirtyOutsideSir(ctx, root) {
  return gitinfo.preflight(root, { work: ctx.config.paths.work, fetch: false }).dirty_outside_sir;
}

// ---------------------------------------------------------------- start

// True when sir's SessionStart hook traced this session: without it the policy gate, done-gate and return
// validator are not running, and a hands-off build must not start (GAPS.md G12).
function hooksTraced(ctx, session) {
  const f = path.join(ctx.runs, 'traces.jsonl');
  if (!fs.existsSync(f)) return false;
  const needle = JSON.stringify(String(session));
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!line.includes(needle) || !line.includes('"session_start"')) continue;
    try { const r = JSON.parse(line); if (r.session === session && r.event === 'session_start') return true; } catch { /* skip */ }
  }
  return false;
}

// `--tasks A..B` (`BRAC-115..BRAC-119` or `BRAC-115..119`) or `A,B,C`, in the order given.
function parseTaskList(text) {
  const out = [];
  for (const part of String(text).split(',').map((x) => x.trim()).filter(Boolean)) {
    const m = /^([A-Za-z][A-Za-z0-9]*-)(\d+)\.\.([A-Za-z][A-Za-z0-9]*-)?(\d+)$/.exec(part);
    if (!m) { out.push(part); continue; }
    if (m[3] && m[3] !== m[1]) return { error: `--tasks range ${part} mixes prefixes` };
    const a = Number(m[2]);
    const b = Number(m[4]);
    if (b < a || b - a > 500) return { error: `--tasks range ${part} is empty or too long` };
    for (let n = a; n <= b; n++) out.push(`${m[1]}${String(n).padStart(m[2].length, '0')}`);
  }
  return { ids: [...new Set(out)] };
}

// A build of a planned feature's tasks (all, or the listed ones): the feature must be planned and imported, every
// listed id must be one of its tasks, and a listed task's dependency outside the list must already be on HEAD.
function subsetOf(ctx, root, feature, tasks) {
  if (!plan.SLUG_RE.test(feature)) return { error: `--feature must be a kebab-case feature slug (got "${feature}")` };
  let ps;
  try { ps = plan.status(ctx, feature, { cwd: root }); } catch { ps = null; }
  if (!ps || ps.next !== 'done') {
    const imported = ps && featureTasks(ctx, root, feature, 'HEAD').length > 0;
    const unapproved = ps ? ['spec', 'plan'].filter((g) => ps.gates[g].status !== 'approved') : [];
    if (imported && unapproved.length) return { error: `feature "${feature}" has imported tasks but no recorded approval of its ${unapproved.join(' and ')} (sir plan status ${feature}). A person approves them: if you already did, record it with ${unapproved.map((g) => `sir plan approve ${feature} ${g}`).join(' then ')}, commit work/specs/${feature}/approvals.json, and start again` };
    return { error: `feature "${feature}" is not planned and imported (sir plan status ${feature}${ps ? `: next ${ps.next}` : ''}); plan it first` };
  }
  const all = featureTasks(ctx, root, feature, 'HEAD');
  const byId = new Map(all.map((t) => [t.id, t]));
  let ids = all.map((t) => t.id);
  if (tasks && tasks !== true) {
    const p = parseTaskList(tasks);
    if (p.error) return p;
    const unknown = p.ids.find((id) => !byId.has(id));
    if (unknown) return { error: `${unknown} is not a task of feature ${feature} (its tasks: ${ids.join(', ')})` };
    const listed = new Set(p.ids);
    ids = ids.filter((id) => listed.has(id));
  }
  for (const id of ids) {
    for (const dep of byId.get(id).depends_on) {
      if (!ids.includes(dep) && !(byId.get(dep) || {}).integrated) return { error: `${id} depends on ${dep}, which is not in the list and not integrated on this branch: build it first (or merge its PR), or add it to --tasks` };
    }
  }
  if (!ids.length) return { error: `feature ${feature} has no imported tasks` };
  return { feature, ids };
}

function start(cwd, slug, { brief = null, session = null, feature = null, tasks = null } = {}) {
  const ctx = work.context(cwd);
  const root = rootOf(cwd, ctx);
  if (!plan.SLUG_RE.test(String(slug))) return refuse(`slug must be lowercase kebab-case (got "${slug}")`);
  const cc = ccversion.check();
  if (cc.status === 'too_old') return refuse(ccversion.message(cc));
  const warnings = cc.status === 'unknown' ? [ccversion.message(cc)] : [];
  if (!readiness.sandboxStatus(root).enabled) warnings.push('Claude Code\'s OS sandbox is off for this repo, so a hands-off build runs Bash with your full user rights and network. Turn it on with `sir policy suggest-settings --write` (or /sandbox); where the repo\'s rules forbid the agent editing .claude/settings*.json, ask the owner to run it. See docs/threat-model.md');
  if (session && !hooksTraced(ctx, String(session))) {
    return refuse(`sir's hooks are not running in session ${session} (no session_start trace): the policy gate, done-gate and return validator would be off. Enable the sir plugin with its hooks (check /plugin, then /reload-plugins or restart Claude Code) and run /sir:build again`);
  }
  const existing = readState(ctx, slug);
  const branch = existing ? existing.branch : `build/${slug}`;
  const elsewhere = checkedOutElsewhere(root, branch);
  if (elsewhere) return refuse(`${branch} is checked out in another worktree (${elsewhere}); the build runs in the main checkout`);
  const current = repo.currentBranch(root);
  const dirty = current === branch ? [] : dirtyOutsideSir(ctx, root);
  if (dirty.length) return refuse(`tracked changes outside sir state in the main checkout: ${dirty.slice(0, 5).join(', ')} (commit or revert them first)`);
  if (existing) {
    const steps = [];
    if (current !== branch) {
      const r = git(root, ['checkout', '-q', branch]);
      if (r.code !== 0) return refuse(`could not switch to ${branch}: ${r.err || r.out}`);
      steps.push(`switched from ${current} to ${branch}`);
    }
    return { ok: true, resumed: true, slug, branch, state: existing, steps, ...(warnings.length ? { warnings } : {}) };
  }
  if (tasks && !feature) return refuse('--tasks needs --feature <feature-slug>: the tasks are a planned feature\'s');
  let subset = null;
  if (feature) {
    subset = subsetOf(ctx, root, String(feature), tasks);
    if (subset.error) return refuse(subset.error);
  } else if (!brief || brief === true) return refuse(`no build "${slug}" yet: pass --brief <path> to start one, or --feature <slug> [--tasks <ids>] to build a planned feature's tasks`);
  const briefAbs = brief && brief !== true ? path.resolve(cwd, String(brief)) : null;
  if (briefAbs && (!fs.existsSync(briefAbs) || !fs.statSync(briefAbs).isFile())) return refuse(`the brief ${brief} does not exist`);
  if (git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]).code === 0) return refuse(`${branch} already exists but has no build state; delete or rename the branch, or pick another slug`);
  const base = repo.headCommit(root);
  if (!base) return refuse('the main checkout has no commit to branch from');
  const r = git(root, ['checkout', '-q', '-b', branch]);
  if (r.code !== 0) return refuse(`could not create ${branch}: ${r.err || r.out}`);
  const relBrief = briefAbs ? path.relative(root, briefAbs) : null;
  const state = writeState(ctx, slug, {
    slug, brief: !briefAbs ? null : relBrief.startsWith('..') || path.isAbsolute(relBrief) ? briefAbs : posix(relBrief),
    ...(subset ? { feature: subset.feature, tasks: subset.ids } : {}),
    branch, base, started: new Date().toISOString(),
    integrated: [], fixed: null, shipped: null, stopped: null,
  });
  return { ok: true, resumed: false, slug, branch, state, steps: [`created ${branch} from ${current} at ${base.slice(0, 12)}`], ...(warnings.length ? { warnings } : {}) };
}

// ---------------------------------------------------------------- assumptions

// A build over a subset of a feature's tasks writes its own file in the feature's spec dir.
function assumptionsPath(ctx, slug) {
  const st = readState(ctx, slug);
  const feature = st && st.feature;
  return feature && feature !== slug ? path.join(ctx.workDir, 'specs', feature, `assumptions-${slug}.md`) : path.join(ctx.workDir, 'specs', slug, 'assumptions.md');
}

const oneLine = (s) => String(s).replace(/\s*\n\s*/g, ' ').trim();
const ENTRY_RE = /^## A-(\d+) · (.+)$/;
const FIELD_RE = /^- \*\*(Question|Answer|Why):\*\* (.*)$/;

// The entries of work/specs/<slug>/assumptions.md: { exists, file, entries: [{n, stage, question, answer, why}] }.
function assumptions(ctx, slug) {
  const f = assumptionsPath(ctx, slug);
  const file = posix(path.relative(ctx.root, f));
  if (!fs.existsSync(f)) return { exists: false, file, entries: [] };
  const entries = [];
  let cur = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const h = ENTRY_RE.exec(line);
    if (h) { cur = { n: Number(h[1]), stage: h[2].trim(), question: '', answer: '', why: '' }; entries.push(cur); continue; }
    const m = cur && FIELD_RE.exec(line);
    if (m) cur[m[1].toLowerCase()] = m[2].trim();
  }
  return { exists: true, file, entries };
}

// Markdown list lines for the PR body's ## Assumptions section.
function assumptionLines(a) {
  const lines = a.entries.map((e) => `- **${e.stage}:** ${e.question} → **${e.answer}** (${e.why})`);
  if (!lines.length) lines.push('- none recorded');
  lines.push('', `Recorded in \`${a.file}\`; each is a question the build answered itself with its recommendation.`);
  return lines;
}

function assume(cwd, slug, input) {
  const o = open(cwd, slug);
  if (o.error) return o.error;
  const inp = input && typeof input === 'object' ? input : {};
  const missing = ASSUMPTION_FIELDS.filter((k) => typeof inp[k] !== 'string' || !inp[k].trim());
  if (missing.length) return refuse(`missing field(s): ${missing.join(', ')} (--json {stage, question, answer, why}, each a non-empty string)`);
  const f = assumptionsPath(o.ctx, slug);
  const prev = assumptions(o.ctx, slug);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  if (!prev.exists) {
    fs.writeFileSync(f, `# Assumptions — ${slug}\n\nQuestions this build answered itself with a recommendation (\`sir build assume\`): stage, question, answer, and why.\n`);
  }
  const n = prev.entries.length + 1;
  const entry = ['', `## A-${n} · ${oneLine(inp.stage)}`, `- **Question:** ${oneLine(inp.question)}`, `- **Answer:** ${oneLine(inp.answer)}`, `- **Why:** ${oneLine(inp.why)}`, ''].join('\n');
  const text = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, text.replace(/\n*$/, '\n') + entry);
  return { ok: true, count: n, file: prev.file };
}

// ---------------------------------------------------------------- mark, stop, resume

const isIdList = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim());

function mark(cwd, slug, kind, input) {
  const o = open(cwd, slug);
  if (o.error) return o.error;
  const inp = input && typeof input === 'object' ? input : {};
  if (kind === 'fixed') {
    if (typeof inp.review_run !== 'string' || !inp.review_run.trim()) return refuse('fixed needs review_run (the review run id)');
    if (!isIdList(inp.fixed) || !isIdList(inp.filed)) return refuse('fixed needs fixed[] (finding ids fixed) and filed[] (task ids filed), each a list of strings');
    o.state.fixed = { review_run: inp.review_run, fixed: inp.fixed, filed: inp.filed };
  } else if (kind === 'shipped') {
    if (!Number.isInteger(inp.pr) || inp.pr < 1) return refuse('shipped needs pr (the PR number, an integer)');
    if (typeof inp.url !== 'string' || !inp.url.trim()) return refuse('shipped needs url (the PR URL)');
    o.state.shipped = { pr: inp.pr, url: inp.url };
  } else return { ok: false, usage: true, reason: `usage: build mark <slug> fixed|shipped --json <file> (got "${kind}")` };
  writeState(o.ctx, slug, o.state);
  return { ok: true, slug, [kind]: o.state[kind] };
}

function stop(cwd, slug, { reason, stage = null }) {
  const o = open(cwd, slug);
  if (o.error) return o.error;
  o.state.stopped = { reason: String(reason), stage: stage && stage !== true ? String(stage) : null, at: new Date().toISOString() };
  writeState(o.ctx, slug, o.state);
  return { ok: true, slug, stopped: o.state.stopped };
}

function resume(cwd, slug) {
  const o = open(cwd, slug);
  if (o.error) return o.error;
  const was = o.state.stopped || null;
  o.state.stopped = null;
  writeState(o.ctx, slug, o.state);
  return { ok: true, slug, resumed: !!was, previous: was };
}

// ---------------------------------------------------------------- budget

// Trace rows since the build started: tool calls, per session the last Stop's token total, and per subagent
// the last SubagentStop's total (both are cumulative; a subagent's transcript is its own file, so the two never
// overlap). A session that already held context when the build started (the plan stage run after other work) is
// charged only what it spent after: its last Stop total before the start is `carried_in`, shown apart.
function budgetOf(ctx, state) {
  const since = Date.parse(state.started);
  const allRows = require('./trace').read(ctx);
  const rows = allRows.filter((r) => Date.parse(r.ts) >= since);
  const baseline = new Map();
  for (const r of allRows) if (r.event === 'stop' && r.tokens && Number.isFinite(r.tokens.total) && Date.parse(r.ts) < since) baseline.set(r.session, r.tokens);
  const toolCalls = rows.filter((r) => r.event === 'tool' || r.event === 'tool_failure').length;
  const lastStop = new Map();
  const lastAgent = new Map();
  for (const r of rows) {
    if (!r.tokens || !Number.isFinite(r.tokens.total)) continue;
    if (r.event === 'stop') lastStop.set(r.session, r.tokens);
    else if (r.event === 'subagent_stop') lastAgent.set(r.agent_id || `${r.session}:${lastAgent.size}`, r.tokens);
  }
  const sum = (m, k) => [...m.values()].reduce((a, t) => a + (Number.isFinite(t[k]) ? t[k] : 0), 0);
  const carried = new Map([...lastStop.keys()].filter((k) => baseline.has(k)).map((k) => [k, baseline.get(k)]));
  const subagentTokens = sum(lastAgent, 'total');
  const tokens = Math.max(0, sum(lastStop, 'total') - sum(carried, 'total')) + subagentTokens;
  const usd = Math.round(Math.max(0, sum(lastStop, 'usd') - sum(carried, 'usd') + sum(lastAgent, 'usd')) * 1e6) / 1e6;
  const carriedIn = { tokens: sum(carried, 'total'), usd: Math.round(sum(carried, 'usd') * 1e6) / 1e6 };
  const b = buildConfig(ctx).budget;
  const limits = { max_tool_calls: Number.isInteger(b.max_tool_calls) ? b.max_tool_calls : null, max_tokens: Number.isInteger(b.max_tokens) ? b.max_tokens : null, max_usd: Number.isFinite(b.max_usd) ? b.max_usd : null };
  const used = { tool_calls: toolCalls, tokens, subagent_tokens: subagentTokens, usd };
  const over = [];
  if (limits.max_tool_calls !== null && used.tool_calls > limits.max_tool_calls) over.push('max_tool_calls');
  if (limits.max_tokens !== null && used.tokens > limits.max_tokens) over.push('max_tokens');
  if (limits.max_usd !== null && used.usd > limits.max_usd) over.push('max_usd');
  return { used, limits, exceeded: over.length > 0, over, carried_in: carriedIn };
}

function budget(cwd, slug) {
  const o = open(cwd, slug);
  if (o.error) return o.error;
  return budgetOf(o.ctx, o.state);
}

// ---------------------------------------------------------------- status

const isAncestor = (root, sha, ref) => !!sha && git(root, ['merge-base', '--is-ancestor', sha, ref]).code === 0;

// The task ids in the `<ID>: …` / `<ID>, <ID>: …` subjects reachable from `tip`: the commits sir task commit and
// sir ship commit make, so a task shipped outside a build (plain /sir:do + /sir:ship) is found on the branch.
function shippedIds(root, tip) {
  const ids = new Set();
  const r = git(root, ['log', tip, '--format=%s', '-E', '--grep', '^[A-Z][A-Z0-9]*-[0-9]+(, [A-Z][A-Z0-9]*-[0-9]+)*: ']);
  if (r.code !== 0) return ids;
  for (const line of r.out.split('\n')) {
    const m = /^([A-Z][A-Z0-9]*-\d+(?:, [A-Z][A-Z0-9]*-\d+)*): /.exec(line);
    if (m) for (const id of m[1].split(', ')) ids.add(id);
  }
  return ids;
}

// The feature's imported tasks in dependency order, each with its run state and whether it is on `branch` (a
// branch name, or HEAD): its recorded commit is, or it is done with a verified receipt and its `<ID>:` commit is
// (shipped outside a build, which records no commit in run state).
function featureTasks(ctx, root, slug, branch) {
  let tj;
  try { tj = JSON.parse(fs.readFileSync(path.join(ctx.workDir, 'specs', slug, 'tasks.json'), 'utf8')); } catch { return []; }
  const list = Array.isArray(tj && tj.tasks) ? tj.tasks : [];
  const idOf = new Map(list.map((t) => [t.id, t.imported_as]));
  const known = list.filter((t) => (t.depends_on || []).every((d) => idOf.has(d)));
  const ordered = known.length === list.length ? plan.topo(list) : list;
  const tip = branch === 'HEAD' ? 'HEAD' : `refs/heads/${branch}`;
  let shipped = null;
  const shippedHere = (id, rs) => {
    if (rs.step !== 'done') return false;
    const rec = receipt.read(ctx, id);
    if (!rec || rec.status !== 'verified') return false;
    if (!shipped) shipped = shippedIds(root, tip);
    return shipped.has(id);
  };
  return ordered.filter((t) => t.imported_as).map((t) => {
    const rs = work.getRunState(ctx, t.imported_as) || {};
    const commit = rs.commit || null;
    return {
      id: t.imported_as, step: rs.step || null, commit,
      integrated: isAncestor(root, commit, tip) || isAncestor(root, rs.integrated_as, tip) || shippedHere(t.imported_as, rs),
      depends_on: (t.depends_on || []).map((d) => idOf.get(d)).filter(Boolean),
      files: expectedFiles(ctx, t.imported_as, rs),
    };
  });
}

// The files a task expects to touch: the paths its contract's Inputs name (in backticks, or bare with a
// slash), plus the files its survey found (`files` in run state). Sir state (the work dir, .sir/) never counts:
// every imported contract names its spec and plan.
function expectedFiles(ctx, id, rs) {
  let inputs = '';
  try { inputs = (work.load(ctx, id).parsed || {}).inputs || ''; } catch { /* no contract */ }
  const found = [];
  for (const m of inputs.matchAll(/`([^`\s]+)`/g)) found.push(m[1]);
  for (const m of inputs.replace(/`[^`]*`/g, ' ').matchAll(/(?:^|[\s(])((?:\.?[\w@-]+\/)+[\w.@-]*)/g)) found.push(m[1]);
  if (Array.isArray(rs.files)) found.push(...rs.files.filter((x) => typeof x === 'string'));
  const workDir = `${ctx.config.paths.work}/`;
  const norm = found.map((p) => p.replace(/^\.\//, '').replace(/:\d+(?:-\d+)?$/, '').replace(/[.,;:]+$/, ''))
    .filter((p) => p && (p.includes('/') || /\.\w{1,8}$/.test(p)) && !/^[a-z]+:\/\//i.test(p) && !p.startsWith('.sir/') && !p.startsWith(workDir) && !path.isAbsolute(p));
  return [...new Set(norm)];
}

// Two file lists share a file: the same path, or one is a directory holding the other.
function overlaps(a, b) {
  const under = (x, y) => x === y || (y.endsWith('/') ? x.startsWith(y) : x.startsWith(`${y}/`));
  return a.some((x) => b.some((y) => under(x, y) || under(y, x)));
}

// The tasks to run together: up to `parallel` pending tasks whose dependencies are integrated and whose files
// do not overlap, in dependency order. A requeued task runs alone, first. Tasks with no known files never
// count as overlapping; integration catches a clash and requeues.
function selectBatch(tasks, { parallel = 1, requeue = {} } = {}) {
  const done = new Set(tasks.filter((t) => t.integrated).map((t) => t.id));
  const ready = tasks.filter((t) => !t.integrated && t.depends_on.every((d) => done.has(d)));
  const again = ready.find((t) => requeue[t.id]);
  if (again) return [again];
  const batch = [];
  for (const t of ready) {
    if (batch.length >= parallel) break;
    if (!batch.some((b) => overlaps(b.files || [], t.files || []))) batch.push(t);
  }
  return batch;
}

// The newest finished code review of the build branch (lib/ship.js's PR-body rule), with its upheld count.
function branchReview(ctx, root, state, fixMin) {
  const ship = require('./ship');
  const r = ship.branchReviews(ctx, root, ctx.config.project.default_branch, `refs/heads/${state.branch}`).find((x) => x.profile === 'code');
  if (!r) return null;
  let upheld = [];
  try { upheld = fs.readFileSync(path.join(path.dirname(r.report), 'upheld.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { /* no findings file */ }
  const min = SEV.indexOf(fixMin);
  return {
    run_id: r.run_id, head: r.head, report: posix(path.relative(root, r.report)),
    upheld: upheld.length, at_fix_min: upheld.filter((f) => SEV.indexOf(f.severity) >= min).length, fix_min: fixMin,
  };
}

function readyResult(ctx, branch) {
  const ship = require('./ship');
  try { return JSON.parse(fs.readFileSync(path.join(ship.shipDirOf(ctx, branch), 'ready.json'), 'utf8')); } catch { return null; }
}

// Read-only: the first stage that still has work, from files sir already writes (see NEXT).
function status(cwd, slug) {
  const o = open(cwd, slug);
  if (o.error) return o.error;
  const { ctx, root, state } = o;
  const cfg = buildConfig(ctx);
  const bud = budgetOf(ctx, state);
  const feature = state.feature || slug;
  const ps = plan.status(ctx, feature, { cwd: root });
  const all = featureTasks(ctx, root, feature, state.branch);
  const tasks = Array.isArray(state.tasks) ? all.filter((t) => state.tasks.includes(t.id)) : all;
  const review = branchReview(ctx, root, state, cfg.fix_min);
  const asm = assumptions(ctx, slug);
  const rd = readyResult(ctx, state.branch);
  let next;
  let detail = null;
  let batch = null;
  const pending = tasks.filter((t) => !t.integrated);
  if (state.stopped) { next = 'stopped'; detail = state.stopped.reason; } else if (bud.exceeded) {
    next = 'stopped';
    detail = `budget exceeded: ${bud.over.map((k) => `${k} (${{ max_tokens: bud.used.tokens, max_usd: bud.used.usd, max_tool_calls: bud.used.tool_calls }[k]} > ${bud.limits[k]})`).join(', ')}`;
  } else if (ps.next !== 'done') { next = 'plan'; detail = ps.next; } else if (pending.length) {
    next = 'do';
    batch = selectBatch(tasks, { parallel: cfg.parallel, requeue: state.requeue || {} });
    detail = (batch[0] || pending[0]).id;
    if (!batch.length) batch = [pending[0]];
  } else if (!review) { next = 'review'; } else if (!state.fixed || state.fixed.review_run !== review.run_id) {
    next = 'fix';
    detail = `${review.run_id}: ${review.at_fix_min} upheld finding(s) at ${cfg.fix_min} or above`;
  } else if (!state.shipped) { next = 'ship'; } else if (!rd || rd.exit !== 0) {
    next = 'ready';
    detail = rd ? `the last sir ship ready exited ${rd.exit}` : `no sir ship ready result saved for ${state.branch}`;
  } else next = 'done';
  // G4: when the build ends (done or stopped), what `sir retro signals` found since it started, for the report.
  let lessons = null;
  if (next === 'done' || next === 'stopped') {
    try {
      const sig = require('./retro').signals(root, { from: state.started });
      lessons = { count: sig.signals.length, top: sig.signals.slice(0, 3).map((x) => ({ id: x.id, class: x.class, count: x.count })) };
    } catch { lessons = null; }
  }
  return {
    ok: true, slug, branch: state.branch, next, detail, parallel: cfg.parallel,
    batch: batch && batch.map((t) => ({ id: t.id, files: t.files, depends_on: t.depends_on })),
    plan: { next: ps.next, spec: ps.gates.spec.status, plan: ps.gates.plan.status },
    tasks, review, budget: bud, stopped: state.stopped || null,
    assumptions: { count: asm.entries.length, file: asm.file },
    fixed: state.fixed || null, shipped: state.shipped || null, lessons,
  };
}

// ---------------------------------------------------------------- integrate

// Put a committed task on the build branch: fast-forward when the branch has not moved since the task's base;
// otherwise cherry-pick its commit and run the checks there (a batch's later tasks). A conflicting pick or
// failing checks restore the branch and requeue the task: it runs again alone from the new tip. A second
// failure for the same task stops the build.
function integrate(cwd, slug, id) {
  const o = open(cwd, slug);
  if (o.error) return o.error;
  const { ctx, root, state } = o;
  const current = repo.currentBranch(root);
  if (current !== state.branch) return refuse(`the main checkout is on ${current}, not ${state.branch} (run sir build start ${slug})`);
  const rs = work.getRunState(ctx, id) || {};
  if (!rs.commit) return refuse(`${id} has no commit in its run state (run sir task commit ${id} --cwd <worktree> first)`);
  const record = () => {
    if (!state.integrated.includes(id)) state.integrated = [...state.integrated, id];
    writeState(ctx, slug, state);
  };
  for (const sha of [rs.commit, rs.integrated_as]) {
    if (isAncestor(root, sha, 'HEAD')) { record(); return { ok: true, id, commit: rs.commit, head: repo.headCommit(root), already: true }; }
  }
  if (isAncestor(root, 'HEAD', rs.commit)) {
    const m = git(root, ['merge', '--ff-only', '-q', rs.commit]);
    if (m.code !== 0) return refuse(`cannot fast-forward ${state.branch} to ${id}'s commit ${rs.commit.slice(0, 12)}: ${m.err || m.out}`);
    record();
    return { ok: true, id, commit: rs.commit, head: repo.headCommit(root), already: false, mode: 'fast-forward' };
  }
  const prev = repo.headCommit(root);
  const pick = git(root, ['cherry-pick', rs.commit]);
  if (pick.code !== 0) {
    if (git(root, ['cherry-pick', '--abort']).code !== 0) git(root, ['reset', '-q', '--keep', prev]);
    return requeue(ctx, root, slug, state, id, rs, `cherry-pick conflict onto ${state.branch}: ${(pick.err || pick.out).split('\n')[0]}`);
  }
  const failed = integrationChecks(ctx, root).filter((r) => r.result === 'fail' || r.result === 'error');
  if (failed.length) {
    git(root, ['reset', '-q', '--keep', prev]);
    return requeue(ctx, root, slug, state, id, rs, `checks failed on ${state.branch} after the pick: ${failed.map((r) => r.name).join(', ')} (${failed[0].log || failed[0].error || ''})`);
  }
  const head = repo.headCommit(root);
  work.setRunState(ctx, id, { integrated_as: head });
  record();
  return { ok: true, id, commit: rs.commit, head, already: false, mode: 'cherry-pick' };
}

// Every configured check but checks.setup, in the main checkout.
function integrationChecks(ctx, root) {
  const checks = require('./checks');
  const configured = ctx.config.checks || {};
  if (!Object.keys(configured).filter((n) => n !== checks.RESERVED).length) return [];
  return checks.runWithBaseline({ root, cwd: root, runsDir: ctx.runs, configured, names: ['all'] });
}

// Send a task back for a sequential rerun from the new tip: its worktree is removed (its commit stays on a
// renamed branch), its run state forgets the old attempt, and its todo entry is reopened. The second time
// for the same task stops the build instead.
function requeue(ctx, root, slug, state, id, rs, reason) {
  const n = ((state.requeue || {})[id] || 0) + 1;
  state.requeue = { ...(state.requeue || {}), [id]: n };
  if (n >= 2) {
    state.stopped = { reason: `${id}: integration failed twice: ${reason}`, stage: 'do', at: new Date().toISOString() };
    writeState(ctx, slug, state);
    return refuse(state.stopped.reason, { requeued: false, id, stopped: state.stopped });
  }
  const wtRoot = path.join(root, '.claude', 'worktrees');
  if (rs.worktree && fs.existsSync(rs.worktree) && real(rs.worktree).startsWith(`${real(wtRoot)}${path.sep}`)) {
    git(root, ['worktree', 'remove', '--force', rs.worktree]);
  }
  const kept = rs.branch ? `${rs.branch}-requeue-${n}` : null;
  if (kept && git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${rs.branch}`]).code === 0) git(root, ['branch', '-m', rs.branch, kept]);
  work.setRunState(ctx, id, { step: 'requeued', commit: null, worktree: null, branch: null, base_commit: null, attempts: 0, note: reason });
  const todo = require('./todo');
  try { todo.withLock(path.join(ctx.runs, 'locks', 'todo.lock'), () => todo.markDone(ctx.workDir, id, false)); } catch { /* not in the todo */ }
  writeState(ctx, slug, state);
  return refuse(`${id} requeued: ${reason}. It runs again alone from the new tip of ${state.branch}`, { requeued: true, id, attempt: n, kept_branch: kept });
}

// ---------------------------------------------------------------- task commit

// Paths that are sir state, never part of a task's commit: work/, .sir/ and .claude/worktrees/.
const isSirState = (p, workDir) => p.startsWith('.sir/') || p.startsWith('.claude/worktrees/') || p.startsWith(`${workDir}/`);

// Commit a verified task's worktree as "<ID>: <title>" and record the sha in run state as `commit`.
function commitTask(cwd, id, { where = null } = {}) {
  const ctx = work.context(cwd);
  const def = ctx.config.project.default_branch;
  const workDir = ctx.config.paths.work;
  const rs = work.getRunState(ctx, id) || {};
  const r = receipt.read(ctx, id);
  if (!r || r.status !== 'verified') return refuse(`${id} has no verified receipt (${r ? `status ${r.status}` : 'none'}): verify it and write the receipt first`);
  const target = where || (rs.worktree && fs.existsSync(rs.worktree) ? rs.worktree : cwd);
  const top = repo.worktreeRoot(target);
  if (!top) return refuse(`${target} is not a git checkout`);
  const branch = repo.currentBranch(top);
  if (!branch || branch === 'HEAD') return refuse(`${top} has a detached HEAD: a task commit goes on its task branch`);
  if (branch === def) return refuse(`refusing to commit on the default branch (${def})`);
  const entry = work.list(ctx).find((e) => e.id === id);
  const t = work.load(ctx, id);
  const title = (t.parsed && t.parsed.title) || (entry && entry.title);
  if (!title) return refuse(`${id} is not in the todo index`);
  const message = `${id}: ${title}`;
  const add = git(top, ['add', '-A', '--', '.', ':(exclude).sir', ':(exclude).claude/worktrees', `:(exclude)${workDir}`]);
  if (add.code !== 0) return refuse(`git add failed: ${add.err || add.out}`);
  // Anything sir-owned that was staged before is taken back out of the index (the files stay).
  const staged = git(top, ['diff', '--cached', '--name-only']).out.split('\n').filter(Boolean);
  const sirStaged = staged.filter((p) => isSirState(p, workDir));
  if (sirStaged.length) git(top, ['reset', '-q', '--', ...sirStaged]);
  const files = staged.filter((p) => !isSirState(p, workDir));
  const leftOut = (gitinfo.porcelain(top) || []).map((c) => c.path).filter((p) => isSirState(p, workDir));
  const base = { id, worktree: top, branch, message };
  if (!files.length) {
    const head = repo.headCommit(top);
    if (rs.commit && rs.commit === head) return { ok: true, committed: false, commit: head, ...base, left_out: leftOut };
    // A commit made before its sha was recorded (an interrupted run): the task's own message at HEAD.
    if (head && git(top, ['log', '-1', '--format=%s']).out === message) {
      work.setRunState(ctx, id, { commit: head });
      return { ok: true, committed: false, commit: head, recovered: true, ...base, left_out: leftOut };
    }
    return refuse(`nothing to commit in ${top} for ${id}`, { left_out: leftOut });
  }
  const c = git(top, ['commit', '-q', '-m', message]);
  if (c.code !== 0) return refuse(`git commit failed: ${c.err || c.out}`);
  const commit = repo.headCommit(top);
  work.setRunState(ctx, id, { commit });
  return { ok: true, committed: true, commit, ...base, files, left_out: leftOut };
}

module.exports = {
  NEXT, MAX_PARALLEL, start, status, selectBatch, assume, mark, stop, resume, budget, integrate, commitTask,
  readState, statePath, forBranch, assumptions, assumptionLines,
};
