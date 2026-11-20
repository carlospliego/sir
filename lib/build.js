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
const NEXT = ['stopped', 'sync', 'plan', 'do', 'review', 'fix', 'ship', 'ready', 'done'];
const SEV = ['info', 'low', 'medium', 'high', 'critical'];
const ASSUMPTION_FIELDS = ['stage', 'question', 'answer', 'why'];

function git(cwd, args, { env = null, input = undefined } = {}) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', input, ...(env ? { env: { ...process.env, ...env } } : {}) });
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
// For the build's report: is the OS sandbox on, and how many times did the gate refuse to leave it since the build started.
function sandboxReport(ctx, root, since) {
  let denied = 0;
  try {
    for (const l of fs.readFileSync(path.join(ctx.runs, 'policy-decisions.jsonl'), 'utf8').split('\n')) {
      if (!l.includes('sandbox-bypass')) continue;
      try { const r = JSON.parse(l); if (r.rule === 'sandbox-bypass' && (!since || r.ts >= since)) denied++; } catch { /* a torn line */ }
    }
  } catch { /* no log yet */ }
  let enabled = false;
  try { enabled = readiness.sandboxStatus(root).enabled; } catch { /* unknown counts as off */ }
  return { enabled, bypass_denied: denied };
}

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

// `--tasks A..B` (`APP-115..APP-119` or `APP-115..119`) or `A,B,C`, in the order given.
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
  // Under /sir:yolo the sandbox is off by design (the gate guards secrets instead, docs/threat-model.md): no warning.
  const inRun = (() => { try { return !!require('./yolo').runFor(ctx, slug); } catch { return false; } })();
  if (!inRun && !readiness.sandboxStatus(root).enabled) warnings.push('Claude Code\'s OS sandbox is off for this repo, so a hands-off build runs Bash with your full user rights and network. Turn it on with `sir policy suggest-settings --write` (or /sandbox); where the repo\'s rules forbid the agent editing .claude/settings*.json, ask the owner to run it. See docs/threat-model.md');
  const box = readiness.ensureRunSandbox(root);
  if (!box.ok) return refuse(box.reason);
  const alone = readiness.needsOwnCall(root, 'sir build start');
  if (alone) return alone;
  if (session && !hooksTraced(ctx, String(session))) {
    return refuse(`sir's hooks are not running in session ${session} (no session_start trace): the policy gate, done-gate and return validator would be off. Enable the sir plugin with its hooks (check /plugin, then /reload-plugins or restart Claude Code) and run /sir:build again`);
  }
  const existing = readState(ctx, slug);
  const branch = existing ? existing.branch : `build/${slug}`;
  const elsewhere = checkedOutElsewhere(root, branch);
  if (elsewhere) return refuse(`${branch} is checked out in another worktree (${elsewhere}); the build runs in the main checkout`);
  const current = repo.currentBranch(root);
  // Under /sir:yolo nobody is there to commit a change left in the main checkout (a settings edit between runs): it is
  // carried onto the build branch, committed there and recorded as an assumption. Outside a run a person decides.
  const run = (() => { try { return require('./yolo').runFor(ctx, slug); } catch { return null; } })();
  const dirty = run || current !== branch ? dirtyOutsideSir(ctx, root) : [];
  if (dirty.length && !run) return refuse(`tracked changes outside sir state in the main checkout: ${dirty.slice(0, 5).join(', ')} (commit or revert them first)`);
  const carry = (steps) => {
    if (!dirty.length) return null;
    const c = git(root, ['commit', '-q', '-m', `Commit uncommitted changes found at the start of build ${slug}`, '--', ...dirty]);
    if (c.code !== 0) return refuse(`could not commit the uncommitted changes on ${branch}: ${c.err || c.out}`);
    assume(cwd, slug, { stage: 'start', question: `The main checkout had uncommitted changes: ${dirty.join(', ')}. Build with them or without?`, answer: `Committed them on ${branch}, so the PR carries them`, why: 'Task worktrees are cut from commits, so an uncommitted change would be missing from every task; under /sir:yolo nobody is there to decide' });
    steps.push(`committed uncommitted changes on ${branch}: ${dirty.join(', ')}`);
    return null;
  };
  if (existing) {
    const steps = [];
    if (current !== branch) {
      const r = git(root, ['checkout', '-q', branch]);
      if (r.code !== 0) return refuse(`could not switch to ${branch}: ${r.err || r.out}`);
      steps.push(`switched from ${current} to ${branch}`);
    }
    const bad = carry(steps);
    if (bad) return bad;
    return { ok: true, resumed: true, slug, branch, state: readState(ctx, slug), steps, ...(warnings.length ? { warnings } : {}) };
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
  const steps = [`created ${branch} from ${current || 'the default branch'} at ${base.slice(0, 12)}`];
  const bad = carry(steps);
  if (bad) return bad;
  // Under /sir:yolo after the scaffold merged, init re-runs here so this feature's PR carries what it detects.
  try {
    const ri = require('./yolo').initInCheckout(root, slug);
    if (ri && ri.ok && ri.commit) steps.push(`re-ran init after the scaffold and committed ${ri.files.join(', ')}`);
    else if (ri && !ri.ok) warnings.push(`init after the scaffold failed: ${ri.reason} (the build goes on with the checks it has)`);
  } catch { /* advisory */ }
  return { ok: true, resumed: false, slug, branch, state: readState(ctx, slug) || state, steps, ...(warnings.length ? { warnings } : {}) };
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
  // The surveyor returns {path, lines, why}; a plain path is accepted too.
  if (Array.isArray(rs.files)) found.push(...rs.files.map((x) => (typeof x === 'string' ? x : x && typeof x.path === 'string' ? x.path : null)).filter(Boolean));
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
// do not overlap, in dependency order. A requeued task runs alone, first. With more than one allowed:
// - `hot` files (most tasks change them: lockfiles, changelogs, registries) count as every known task's;
// - `unsafe` (checks that failed while another checkout's checks ran, and passed alone) means one at a time;
// - a task with no known files: `sir build status` proposes it (its survey will say), and `final` (sir build
//   batch-check, after the surveys) runs it alone, since nothing says it is independent.
// `why`, when given, collects why fewer than `parallel` run.
// An append-only hot file (`hot_append`) is no reason to keep tasks apart: when two of them append to it, integrate
// merges both blocks (appendMerge) and the checks and re-verification judge the result; any other conflict
// requeues the task to run alone. So such a file neither counts as every task's nor as an overlap (5.25.0).
function selectBatch(tasks, { parallel = 1, requeue = {}, hot = [], unsafe = null, final = false, hot_append: hotAppendList = [] } = {}, why = null) {
  const mergeable = new Set((hotAppendList || []).map((h) => h.file));
  hot = hot.filter((f) => !mergeable.has(f));
  const say = (w) => { if (why && !why.includes(w)) why.push(w); };
  const done = new Set(tasks.filter((t) => t.integrated).map((t) => t.id));
  const ready = tasks.filter((t) => !t.integrated && t.depends_on.every((d) => done.has(d)));
  const again = ready.find((t) => requeue[t.id]);
  if (again) { say(`${again.id} was requeued: it runs alone`); return [again]; }
  let width = parallel;
  if (width > 1 && unsafe) { width = 1; say(`checks.${unsafe.check} failed while another checkout's checks ran and passed alone on the same tree (${unsafe.at || 'recorded'}): one task at a time until sir build parallel-reset`); }
  if (width > 1 && hot.length) say(`hot files most task commits change count as every task's: ${hot.join(', ')}`);
  const batch = [];
  for (const t of ready) {
    if (batch.length >= width) break;
    const own = t.files || [];
    if (width > 1 && !own.length && final) {
      say(`${t.id} has no known files: it runs alone`);
      if (!batch.length) { batch.push(t); break; }
      continue;
    }
    const files = width > 1 && own.length ? [...own.filter((f) => !mergeable.has(f)), ...hot] : own;
    const clash = batch.find((b) => overlaps(b._files || b.files || [], files));
    if (!clash) { batch.push(width > 1 ? Object.assign(Object.create(null), t, { _files: files }) : t); continue; }
    if (width > 1) say(`${t.id} shares files with ${clash.id}`);
  }
  return batch.map((t) => { if (!t._files) return t; const { _files, ...rest } = t; return rest; });
}

// What each finished task changed: its receipt's files_changed (every verified task has one), else its
// recorded commit. Sir state never counts. Newest first.
function changedByTask(ctx, root) {
  const workDir = ctx.config.paths.work;
  const out = new Map();
  const norm = (p) => {
    if (typeof p !== 'string' || !p) return null;
    let rel = path.isAbsolute(p) ? posix(path.relative(root, p)) : p;
    rel = rel.replace(/^\.\//, '').replace(/^\.claude\/worktrees\/[^/]+\//, '');
    return !rel || rel.startsWith('..') || isSirState(rel, workDir) || rel.startsWith('.git/') ? null : rel;
  };
  const rdir = path.join(ctx.runs, 'receipts');
  let names = [];
  try { names = fs.readdirSync(rdir).filter((n) => n.endsWith('.json')); } catch { names = []; }
  for (const n of names) {
    try {
      const r = JSON.parse(fs.readFileSync(path.join(rdir, n), 'utf8'));
      const id = r.task_id || n.replace(/\.json$/, '');
      const files = (r.files_changed || []).map((c) => norm(typeof c === 'string' ? c : c && (c.path || c.file))).filter(Boolean);
      out.set(id, { id, files: [...new Set(files)], at: fs.statSync(path.join(rdir, n)).mtimeMs });
    } catch { /* unreadable receipt */ }
  }
  const tdir = path.join(ctx.runs, 'tasks');
  let ids = [];
  try { ids = fs.readdirSync(tdir); } catch { ids = []; }
  for (const id of ids) {
    if (out.has(id)) continue;
    const f = path.join(tdir, id, 'state.json');
    try {
      const st = JSON.parse(fs.readFileSync(f, 'utf8'));
      const files = st && st.commit ? commitFiles(root, st.commit, workDir) : null;
      if (files) out.set(id, { id, files, at: fs.statSync(f).mtimeMs });
    } catch { /* no state */ }
  }
  return [...out.values()].filter((r) => r.files.length).sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
}

// Files at least half of the project's recent tasks changed (the newest 30), once there are at least 6: two
// tasks in a batch would both change them and their picks would conflict.
const HOT_SAMPLE = 30;
const HOT_MIN = 6;
function hotCounts(rows) {
  if (rows.length < HOT_MIN) return [];
  const counts = new Map();
  for (const r of rows) for (const p of r.files) counts.set(p, (counts.get(p) || 0) + 1);
  return [...counts].filter(([, c]) => c * 2 >= rows.length).map(([file, changed]) => ({ file, changed })).sort((a, b) => (a.file < b.file ? -1 : 1));
}
function hotFiles(ctx, root) { return hotCounts(changedByTask(ctx, root).slice(0, HOT_SAMPLE)).map((h) => h.file); }

// Per file, from one task's diff (git diff -U0): was the change a pure append, lines added in one block and none
// removed? A Map of path → boolean, for the paths the diff shows.
function appendShapes(diff) {
  const out = new Map();
  let cur = null;
  const close = () => { if (cur && cur.file) out.set(cur.file, cur.dels === 0 && cur.adds > 0 && cur.hunks === 1); };
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) { close(); cur = { file: null, adds: 0, dels: 0, hunks: 0 }; continue; }
    if (!cur) continue;
    if (line.startsWith('+++ ')) { cur.file = line === '+++ /dev/null' ? null : line.slice(4).replace(/^b\//, ''); continue; }
    if (line.startsWith('--- ')) continue;
    if (line.startsWith('@@')) cur.hunks++;
    else if (line.startsWith('+')) cur.adds++;
    else if (line.startsWith('-')) cur.dels++;
  }
  close();
  return out;
}

// Hot files that recent tasks change mostly by appending (a registry: a test matrix, a list of targets): for each,
// how many of the sampled tasks changed it, and in how many of the task diffs sir could read the change was a pure
// append, with a one-line suggestion. One git diff per sampled task that changed a hot file, none when no file is
// hot. sir build integrate merges a conflict on one of these when both sides only appended (appendMerge).
const APPEND_MIN = 3;
function hotAppend(ctx, root) {
  const rows = changedByTask(ctx, root).slice(0, HOT_SAMPLE);
  const hot = hotCounts(rows);
  if (!hot.length) return [];
  const files = hot.map((h) => h.file);
  const seen = new Map(files.map((f) => [f, { read: 0, appends: 0 }]));
  for (const r of rows) {
    const touched = files.filter((f) => r.files.includes(f));
    if (!touched.length) continue;
    const rs = work.getRunState(ctx, r.id) || {};
    if (!rs.commit) continue;
    const args = rs.base_commit ? ['diff', `${rs.base_commit}...${rs.commit}`] : ['diff-tree', '-p', '--root', '--no-commit-id', rs.commit];
    const d = git(root, ['-c', 'core.quotePath=false', ...args, '-U0', '--no-color', '--no-ext-diff', '--no-renames', '--', ...touched]);
    if (d.code !== 0) continue;
    for (const [f, pure] of appendShapes(d.out)) {
      const x = seen.get(f);
      if (!x) continue;
      x.read++;
      if (pure) x.appends++;
    }
  }
  return hot.map((h) => ({ ...h, tasks: rows.length, ...seen.get(h.file) }))
    .filter((h) => h.read >= APPEND_MIN && h.appends * 2 > h.read)
    .map((h) => ({ ...h, suggestion: `${h.file} changes in ${h.changed} of ${h.tasks} recent tasks, by appending in ${h.appends} of the ${h.read} sir read: split it into one fragment per task (e.g. ${fragmentOf(h.file)}) so tasks stop conflicting` }));
}

// Where one task's fragment of a registry file could live: tests/matrix.json → tests/matrix.d/<task>.json.
function fragmentOf(file) {
  const ext = path.posix.extname(file);
  const dir = path.posix.dirname(file);
  return `${dir === '.' ? '' : `${dir}/`}${path.posix.basename(file, ext)}.d/<task>${ext}`;
}

// The files a commit changed, without sir state; null when the commit is not in this repository.
function commitFiles(root, sha, workDir) {
  const r = git(root, ['diff-tree', '--no-commit-id', '-r', '--name-only', '--root', sha]);
  if (r.code !== 0) return null;
  return r.out.split('\n').filter((p) => p && !isSirState(p, workDir));
}

// Checks marked unsafe to run in parallel (lib/checks.js), or null.
function parallelUnsafe(ctx) { return require('./checks').parallelUnsafe(ctx.runs); }

// The selection inputs for this project: hot files and unsafe checks, read only when more than one may run.
function limitsOf(ctx, root, parallel) {
  if (parallel <= 1) return { hot: [], unsafe: null, hot_append: [] };
  return { hot: hotFiles(ctx, root), unsafe: parallelUnsafe(ctx), hot_append: hotAppend(ctx, root) };
}

// After the surveys: which of a batch's tasks still run together, now that their survey files are known.
// The rest wait for a later batch (release their claims).
function batchCheck(cwd, slug, ids) {
  const o = open(cwd, slug);
  if (o.error) return o.error;
  const { ctx, root, state } = o;
  if (!ids.length) return refuse('name the batch\'s task ids, in batch order');
  const tasks = featureTasks(ctx, root, state.feature || slug, state.branch);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const unknown = ids.filter((id) => !byId.has(id));
  if (unknown.length) return refuse(`not tasks of this build: ${unknown.join(', ')}`);
  const cfg = buildConfig(ctx);
  const why = [];
  const chosen = selectBatch(ids.map((id) => ({ ...byId.get(id), integrated: false, depends_on: [] })), { parallel: Math.min(cfg.parallel, ids.length), final: true, ...limitsOf(ctx, root, cfg.parallel) }, why);
  const keep = chosen.map((t) => t.id);
  return { ok: true, slug, keep, defer: ids.filter((id) => !keep.includes(id)), why };
}

// Predicted against actual files for every finished task (receipt, else commit): how often a prediction missed a file, and how
// often two tasks predicted to be independent changed a file in common. Read-only.
function parallelStats(cwd) {
  const ctx = work.context(cwd);
  const root = rootOf(cwd, ctx);
  const rows = changedByTask(ctx, root).sort((a, b) => a.id.localeCompare(b.id)).map((r) => {
    let predicted = [];
    try { predicted = expectedFiles(ctx, r.id, work.getRunState(ctx, r.id) || {}); } catch { predicted = []; }
    return { id: r.id, predicted, actual: r.files };
  });
  const covered = (p, f) => p.some((x) => overlaps([x], [f]));
  const missed = rows.filter((r) => r.actual.some((f) => !covered(r.predicted, f)));
  let disjoint = 0;
  let clashed = 0;
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const [x, y] = [rows[i], rows[j]];
      if (!x.predicted.length || !y.predicted.length || overlaps(x.predicted, y.predicted)) continue;
      disjoint++;
      if (overlaps(x.actual, y.actual)) clashed++;
    }
  }
  const rate = (a, b) => (b ? Math.round((a / b) * 1000) / 1000 : null);
  return {
    ok: true, tasks: rows.length, no_prediction: rows.filter((r) => !r.predicted.length).length,
    missed: missed.length, miss_rate: rate(missed.length, rows.length),
    pairs: { predicted_disjoint: disjoint, actually_overlapped: clashed, rate: rate(clashed, disjoint) },
    hot: hotFiles(ctx, root), hot_append: hotAppend(ctx, root), unsafe: parallelUnsafe(ctx),
  };
}

// The PR body's lines about tasks that ran in a batch: the picks re-verified on the build branch and the
// tasks requeued to run alone. None when every task fast-forwarded.
function parallelLines(state) {
  const L = [];
  if ((state.reverified || []).length) L.push(`- Cherry-picked, then every criterion verified again on the build branch: ${state.reverified.join(', ')}`);
  const am = Object.entries(state.appends_merged || {});
  if (am.length) L.push(`- Conflicts where both sides only appended, merged by sir (both blocks kept, the build branch's first), then checked and verified again: ${am.map(([id, files]) => `${id} (${files.join(', ')})`).join(', ')}`);
  const rq = Object.entries(state.requeue || {});
  if (rq.length) L.push(`- Requeued and run again alone: ${rq.map(([id, n]) => (n > 1 ? `${id} (×${n})` : id)).join(', ')}`);
  return L;
}

function parallelReset(cwd) {
  const ctx = work.context(cwd);
  const was = parallelUnsafe(ctx);
  require('./checks').resetParallel(ctx.runs);
  return { ok: true, cleared: was };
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

// The most tasks a batch may hold now: build.parallel, or 1 while the checks are marked parallel-unsafe.
function parallelWidth(ctx, root, parallel) { return parallel > 1 && parallelUnsafe(ctx) ? 1 : parallel; }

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
  const why = [];
  const lim = limitsOf(ctx, root, cfg.parallel);
  const pending = tasks.filter((t) => !t.integrated);
  // A /sir:yolo secret-guard denial blocks the action only; the build goes on (5.23.0).
  // A sync that needed a session (sir build sync): its review ran before the default branch came in, so it runs again.
  let rev = review;
  if (rev && state.rereview && git(root, ['merge-base', '--is-ancestor', state.rereview, rev.head || 'HEAD']).code !== 0) rev = null;
  if (state.stopped) { next = 'stopped'; detail = state.stopped.reason; } else if (state.sync) {
    next = 'sync';
    detail = state.sync.conflicts ? `${state.branch} has conflicts with ${ctx.config.project.default_branch}: ${state.sync.conflicts.join(', ')}` : `checks failed after ${ctx.config.project.default_branch} came in: ${(state.sync.checks_failed || []).join(', ')}`;
  } else if (bud.exceeded) {
    next = 'stopped';
    detail = `budget exceeded: ${bud.over.map((k) => `${k} (${{ max_tokens: bud.used.tokens, max_usd: bud.used.usd, max_tool_calls: bud.used.tool_calls }[k]} > ${bud.limits[k]})`).join(', ')}`;
  } else if (ps.next !== 'done') { next = 'plan'; detail = ps.next; } else if (state.reverify) {
    next = 'do';
    detail = state.reverify.id;
    batch = tasks.filter((t) => t.id === state.reverify.id);
    why.push(`${detail} waits for its criteria to pass again on ${state.branch}`);
  } else if (pending.length) {
    next = 'do';
    batch = selectBatch(tasks, { parallel: cfg.parallel, requeue: state.requeue || {}, ...lim }, why);
    for (const h of lim.hot_append) if (!why.includes(h.suggestion)) why.push(h.suggestion);
    detail = (batch[0] || pending[0]).id;
    if (!batch.length) batch = [pending[0]];
  } else if (!rev) { next = 'review'; } else if (!state.fixed || state.fixed.review_run !== rev.run_id) {
    next = 'fix';
    detail = `${rev.run_id}: ${rev.at_fix_min} upheld finding(s) at ${cfg.fix_min} or above`;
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
    parallel_width: parallelWidth(ctx, root, cfg.parallel), parallel_why: why, hot_append: lim.hot_append,
    batch: batch && batch.map((t) => ({ id: t.id, files: t.files, depends_on: t.depends_on })),
    reverify: state.reverify ? { id: state.reverify.id, head: state.reverify.head, cwd: real(root), since: state.reverify.at } : null,
    plan: { next: ps.next, spec: ps.gates.spec.status, plan: ps.gates.plan.status },
    tasks, review, budget: bud, stopped: state.stopped || null,
    assumptions: { count: asm.entries.length, file: asm.file },
    fixed: state.fixed || null, shipped: state.shipped || null, lessons,
    sandbox: sandboxReport(ctx, root, state.started),
    // In a /sir:yolo feature checkout Claude Code asks before EnterWorktree into a task worktree nested in it (it
    // enters only those under the repository's .claude/worktrees/), and a stage session has nobody to answer: /sir:do
    // works on the task worktree by its path there instead.
    enter_worktree: !repo.featureCheckoutOf(root),
    // Under /sir:yolo (the initiative it builds this for): no question round, and the PR is merged when green.
    yolo: (() => { try { return require('./yolo').runFor(ctx, slug); } catch { return null; } })(),
  };
}

// ---------------------------------------------------------------- sync

// Files sir writes and owns in a tracked form: on a conflict with the default branch they are resolved here, never
// by a session. Records only grow, so both sides are kept (git merge-file --union); what init writes is taken from
// the default branch, then init re-runs in the checkout (the same inputs give the same files).
const UNION_RE = (workDir) => new RegExp(`^(${workDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/.*\\.(md|json|jsonl)|\\.sir/lessons\\.md)$`);
const INIT_FILES = new Set(['.sir/config.yaml', 'CLAUDE.md', '.claude/settings.json', '.gitignore']);

// Carry the default branch, as origin has it now, into the build branch in its checkout (5.26.0: features that build
// at once merge one after another, so a PR is brought up to date before it merges). Already contained: nothing to do.
// Otherwise a merge commit, sir-state conflicts resolved as above, then every check. Clean and green: pushed when
// `push`, and the saved `sir ship ready` result dropped, so CI judges the new head. A conflict in any other file, or
// a failing check, is left for a stage session (`next: sync`): it resolves the files or fixes the code, then
// `sir build sync <slug> --continue` commits the merge and runs the checks again; the build then goes back through
// review, fix and ship, since its review ran before the default branch came in.
function sync(cwd, slug, { push = false, cont = false } = {}) {
  const o = open(cwd, slug);
  if (o.error) return o.error;
  const { ctx, root, state } = o;
  const def = ctx.config.project.default_branch;
  if (repo.currentBranch(root) !== state.branch) return refuse(`the checkout at ${root} is on ${repo.currentBranch(root)}, not ${state.branch}`);
  const workDir = ctx.config.paths.work;
  const save = (patch) => { const cur = readState(ctx, slug) || state; Object.assign(cur, patch); writeState(ctx, slug, cur); return cur; };
  const inMerge = () => fs.existsSync(path.join(repo.gitDirOf(repo.findDotGit(root)) || path.join(root, '.git'), 'MERGE_HEAD'));
  let summary = null;
  let resolvedBySession = false;
  if (!cont) {
    if (state.sync) return refuse(`a sync of ${state.branch} waits for a session: resolve it, then sir build sync ${slug} --continue`, { sync: state.sync });
    const fe = git(root, ['fetch', '-q', 'origin', def]);
    if (fe.code !== 0) return refuse(`git fetch origin ${def}: ${fe.err || fe.out}`);
    const target = `origin/${def}`;
    if (git(root, ['merge-base', '--is-ancestor', target, 'HEAD']).code === 0) return { ok: true, slug, merged: false };
    const before = repo.headCommit(root);
    const m = git(root, ['merge', '--no-ff', '--no-edit', '-m', `Merge ${def} into ${state.branch}`, target]);
    if (m.code !== 0) {
      const conflicted = git(root, ['diff', '--name-only', '--diff-filter=U']).out.split('\n').filter(Boolean);
      if (!conflicted.length) { git(root, ['merge', '--abort']); return refuse(`git merge ${target}: ${m.err || m.out}`); }
      const union = UNION_RE(workDir);
      let reinit = false;
      const left = [];
      for (const file of conflicted) {
        if (INIT_FILES.has(file)) { git(root, ['checkout', '--theirs', '--', file]); git(root, ['add', '--', file]); reinit = true; continue; }
        if (union.test(file)) {
          const show = (n) => { const r = spawnSync('git', ['show', `:${n}:${file}`], { cwd: root }); return r.status === 0 ? r.stdout : Buffer.alloc(0); };
          const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'sir-sync-'));
          const [b, ours, theirs] = [1, 2, 3].map((n) => { const p = path.join(tmp, String(n)); fs.writeFileSync(p, show(n)); return p; });
          const r = spawnSync('git', ['merge-file', '-p', '--union', ours, b, theirs], { cwd: root });
          fs.rmSync(tmp, { recursive: true, force: true });
          if (r.stdout) { fs.writeFileSync(path.join(root, file), r.stdout); git(root, ['add', '--', file]); continue; }
        }
        left.push(file);
      }
      if (left.length) {
        save({ sync: { at: new Date().toISOString(), from: before, conflicts: left, reinit } });
        return refuse(`${state.branch} has conflicts with ${def} in ${left.join(', ')}: the next stage of this build resolves them (sir build sync ${slug} --continue)`, { slug, conflicts: left });
      }
      const c = git(root, ['commit', '-q', '--no-edit']);
      if (c.code !== 0) { git(root, ['merge', '--abort']); return refuse(`commit of the merge: ${c.err || c.out}`); }
      if (reinit) { try { require('./yolo').initInCheckout(root, slug); } catch { /* the checks judge */ } }
    }
    summary = `${git(root, ['rev-list', '--count', `${before}..${target}`]).out} commit(s) of ${def}`;
  } else {
    if (!state.sync) return refuse(`no sync of ${state.branch} is waiting: run sir build sync ${slug}`);
    const files = state.sync.conflicts || [];
    const marked = files.filter((file) => { try { return /^(<{7}|>{7}|={7})( |$)/m.test(fs.readFileSync(path.join(root, file), 'utf8')); } catch { return false; } });
    if (marked.length) return refuse(`conflict markers are still in ${marked.join(', ')}: resolve them first`, { conflicts: marked });
    if (inMerge()) {
      if (files.length) git(root, ['add', '--', ...files]);
      const c = git(root, ['commit', '-q', '--no-edit']);
      if (c.code !== 0) return refuse(`commit of the merge: ${c.err || c.out}`);
      if (state.sync.reinit) { try { require('./yolo').initInCheckout(root, slug); } catch { /* the checks judge */ } }
    }
    resolvedBySession = true;
    summary = files.length ? `resolved ${files.join(', ')}` : 'fixed after the checks failed';
  }
  const failed = integrationChecks(ctx, root).filter((r) => r.result === 'fail' || r.result === 'error');
  if (failed.length) {
    save({ sync: { ...((readState(ctx, slug) || {}).sync || {}), at: new Date().toISOString(), conflicts: null, checks_failed: failed.map((r) => r.name), log: failed[0].log || failed[0].error || null } });
    return refuse(`checks failed on ${state.branch} after ${def} came in: ${failed.map((r) => r.name).join(', ')}: the next stage of this build fixes them (sir build sync ${slug} --continue)`, { slug, checks_failed: failed.map((r) => r.name) });
  }
  const head = repo.headCommit(root);
  // A session changed code to get here: review, fix and ship again (ship pushes and reuses the PR), and the saved
  // ready result is dropped. A clean merge keeps it: sir yolo merge polls the PR afresh and pins its new head.
  if (resolvedBySession) { try { fs.rmSync(path.join(require('./ship').shipDirOf(ctx, state.branch), 'ready.json'), { force: true }); } catch { /* none */ } }
  save(resolvedBySession ? { sync: null, rereview: head, shipped: null } : { sync: null });
  let pushed = false;
  if (push && !resolvedBySession) {
    const p = git(root, ['push', '-q', 'origin', `HEAD:refs/heads/${state.branch}`]);
    if (p.code !== 0) return refuse(`git push origin ${state.branch}: ${p.err || p.out}`, { slug });
    pushed = true;
  }
  return { ok: true, slug, merged: true, head, summary, pushed, ...(resolvedBySession ? { next: 'review' } : {}) };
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
  const alone = readiness.needsOwnCall(root, 'sir build integrate');
  if (alone) return alone;
  const current = repo.currentBranch(root);
  if (current !== state.branch) return refuse(`the main checkout is on ${current}, not ${state.branch} (run sir build start ${slug})`);
  if (state.reverify) {
    if (state.reverify.id === id) return { ok: true, id, reverify: true, head: state.reverify.head, mode: 'cherry-pick', reason: `${id} waits for its criteria to pass again on ${state.branch}: verify them in the main checkout, then sir build reverify ${slug} ${id}` };
    return refuse(`${state.reverify.id} was cherry-picked and waits for its criteria to pass again on ${state.branch}: sir build reverify ${slug} ${state.reverify.id} first`);
  }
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
  const change = taskChange(root, id, rs, prev);
  if (change.error) return refuse(change.error);
  const pick = git(root, ['cherry-pick', change.sha]);
  let appended = null;
  if (pick.code !== 0) {
    appended = resolveAppends(ctx, root);
    if (!appended) {
      if (git(root, ['cherry-pick', '--abort']).code !== 0) git(root, ['reset', '-q', '--keep', prev]);
      return requeue(ctx, root, slug, state, id, rs, `cherry-pick conflict onto ${state.branch}: ${(pick.err || pick.out).split('\n')[0]}`);
    }
  }
  const failed = integrationChecks(ctx, root).filter((r) => r.result === 'fail' || r.result === 'error');
  if (failed.length) {
    git(root, ['reset', '-q', '--keep', prev]);
    return requeue(ctx, root, slug, state, id, rs, `checks failed on ${state.branch} after the pick: ${failed.map((r) => r.name).join(', ')} (${failed[0].log || failed[0].error || ''})`);
  }
  // Its criteria were verified without the batch-mates now under it: it counts as integrated only once they
  // pass again here (sir build reverify), the floor a sequential build has.
  const head = repo.headCommit(root);
  state.reverify = { id, prev, head, at: new Date().toISOString(), ...(appended ? { appends_merged: appended } : {}) };
  writeState(ctx, slug, state);
  return {
    ok: true, id, commit: rs.commit, head, already: false, mode: 'cherry-pick', reverify: true, picked: change.commits,
    ...(appended ? { appends_merged: appended } : {}),
    reason: `verify ${id}'s criteria in the main checkout (on ${state.branch}), record them, then sir build reverify ${slug} ${id}`,
  };
}

// A task's own changes as one commit to cherry-pick: everything from the commit its branch was cut from (or last
// merged in) to its tip, so a branch with several commits, or with the build branch merged into it, lands whole and
// only once. The base is where the task branch and the build branch last met (git merge-base); a recorded
// base_commit that is not on the build branch (a task cut from somewhere else) is used instead, so only the task's
// own commits come. A tip whose only parent is that base is picked as it is; otherwise a commit with the tip's tree
// on the base is made for the pick (git commit-tree), with the message and author of the task's own `<ID>: ` commit.
// Picking only the tip (before 5.25.0) dropped the earlier commits, or conflicted on them, and refused a merge.
function taskChange(root, id, rs, head) {
  const tip = rs.commit;
  const mb = git(root, ['merge-base', head, tip]).out || null;
  const rb = rs.base_commit && isAncestor(root, rs.base_commit, tip) ? rs.base_commit : null;
  const base = rb && !(mb && isAncestor(root, rb, mb)) ? rb : mb;
  if (!base) return { error: `${id}'s commit ${tip.slice(0, 12)} shares no history with the build branch: it cannot be integrated` };
  const parents = git(root, ['rev-parse', `${tip}^@`]).out.split('\n').filter(Boolean);
  if (parents.length === 1 && parents[0] === base) return { sha: tip, base, commits: 1 };
  const shas = git(root, ['rev-list', '--no-merges', `${base}..${tip}`]).out.split('\n').filter(Boolean);
  const own = shas.find((sha) => git(root, ['log', '-1', '--format=%s', sha]).out.startsWith(`${id}: `)) || tip;
  const [name, email, date] = git(root, ['log', '-1', '--format=%an%x00%ae%x00%aI', own]).out.split('\0');
  const msg = git(root, ['log', '-1', '--format=%B', own]).out;
  const c = git(root, ['commit-tree', `${tip}^{tree}`, '-p', base, '-F', '-'], { input: `${msg}\n`, env: { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date } });
  if (c.code !== 0 || !c.out) return { error: `could not prepare ${id}'s changes for the pick: ${c.err || c.out}` };
  return { sha: c.out, base, commits: shas.length };
}

// Where `ours` is `base` with one block of lines inserted and nothing else changed: { at, block }; else null.
// The insertion point is the longest common prefix, so the same edit always gives the same point.
function insertion(base, ours) {
  if (ours.length <= base.length) return null;
  let p = 0;
  while (p < base.length && base[p] === ours[p]) p++;
  let s = 0;
  while (s < base.length - p && base[base.length - 1 - s] === ours[ours.length - 1 - s]) s++;
  return p + s === base.length ? { at: p, block: ours.slice(p, ours.length - s) } : null;
}

// Both sides of a conflict only appended: the base with ours' block then theirs' block, or null for anything else.
// Safety: `insertion` proves each side is exactly the base plus one inserted block, with no base line changed or
// removed, and both blocks go in at the same point. The result is then the base, every line each side added in that
// side's order, and nothing else: the same text as applying ours' insertion and then theirs' at that point, so
// neither side's change is lost or altered. Whether the two blocks make sense together (a duplicate key, an order
// that matters) is not proven here: the checks and the re-verification judge that, as they judge any clean pick.
// Any other shape (a removed or changed line, two insertion points, a file one side added or deleted) is null, and
// the conflict requeues the task as before.
function appendMerge(base, ours, theirs) {
  const b = String(base).split('\n');
  const o = insertion(b, String(ours).split('\n'));
  const t = insertion(b, String(theirs).split('\n'));
  if (!o || !t || o.at !== t.at) return null;
  return [...b.slice(0, o.at), ...o.block, ...t.block, ...b.slice(o.at)].join('\n');
}

// During a conflicted pick: when every conflicted file is an append-only hot file (hotAppend) and both sides only
// appended to it (appendMerge), write both blocks, ours then theirs, and finish the pick. Returns the files merged,
// or null (the caller aborts the pick and requeues, as for any conflict).
function resolveAppends(ctx, root) {
  const unmerged = [...new Set(git(root, ['-c', 'core.quotePath=false', 'diff', '--name-only', '--diff-filter=U']).out.split('\n').filter(Boolean))];
  if (!unmerged.length) return null;
  let allowed;
  try { allowed = new Set(hotAppend(ctx, root).map((h) => h.file)); } catch { return null; }
  if (!unmerged.every((f) => allowed.has(f))) return null;
  const merged = [];
  for (const f of unmerged) {
    const stages = new Map();
    for (const l of git(root, ['-c', 'core.quotePath=false', 'ls-files', '-u', '--', f]).out.split('\n').filter(Boolean)) {
      const m = /^(\d+) ([0-9a-f]+) ([123])\t/.exec(l);
      if (m) stages.set(m[3], { mode: m[1], sha: m[2] });
    }
    // All three versions, each a regular file: a file one side added or deleted, or a symlink, is not an append.
    if (!['1', '2', '3'].every((k) => stages.has(k) && /^100(644|755)$/.test(stages.get(k).mode))) return null;
    // Read untrimmed bytes: a trailing blank line is part of the file.
    const raw = ['1', '2', '3'].map((k) => spawnSync('git', ['cat-file', 'blob', stages.get(k).sha], { cwd: root }));
    if (raw.some((r) => r.status !== 0 || r.stdout.includes(0))) return null;
    const text = raw.map((r) => r.stdout.toString('utf8'));
    if (text.some((x, i) => !Buffer.from(x, 'utf8').equals(raw[i].stdout))) return null; // not UTF-8 text
    const out = appendMerge(...text);
    if (out === null) return null;
    merged.push({ f, out });
  }
  for (const { f, out } of merged) {
    fs.writeFileSync(path.join(root, f), out);
    if (git(root, ['add', '--', f]).code !== 0) return null;
  }
  const done = git(root, ['cherry-pick', '--continue'], { env: { GIT_EDITOR: 'true' } });
  return done.code === 0 ? merged.map((m) => m.f) : null;
}

// A cherry-picked task's criteria, verified again on the build branch: every agent-judged AC needs a verifier
// return logged after the pick and recorded; enumerate gates run here. All PASS integrates it; anything else
// undoes the pick and requeues it (the second time stops the build).
function reverify(cwd, slug, id) {
  const o = open(cwd, slug);
  if (o.error) return o.error;
  const { ctx, root, state } = o;
  const p = state.reverify;
  if (!p || p.id !== id) return refuse(`${id} is not waiting for re-verification${p ? ` (${p.id} is)` : ''}`);
  if (repo.headCommit(root) !== p.head) return refuse(`${state.branch} moved since ${id} was picked (${p.head.slice(0, 12)} → ${(repo.headCommit(root) || '?').slice(0, 12)}): its verdicts would not be for this tree. Reset it or stop the build`);
  const verify = require('./verify');
  const verdicts = require('./verdicts');
  const vp = verify.plan(ctx, id, { cwd: root });
  const logged = verdicts.read(ctx.runs, id, p.at);
  const runs = verify.readAcs(ctx, id).runs.filter((r) => r.source !== 'agent-returns');
  const last = runs[runs.length - 1];
  const fresh = last && last.returns_through && last.returns_through > p.at;
  const results = new Map(((last && last.results) || []).map((r) => [r.index, r]));
  const failing = [];
  const unverified = [];
  const afterPassed = [];
  for (const ac of vp.acs) {
    // Enumerate gates, and the after-commit criteria (the build branch is a committed tree), run here.
    if (ac.method === 'enumerate' || ac.method === 'after-commit') {
      const r = require('./checks').enumerate({ command: ac.enumerate, cwd: root, logsDir: path.join(ctx.runs, 'logs'), label: `${id}-ac${ac.index}-reverify` });
      if (r.verdict !== 'PASS') failing.push(`AC${ac.index} (${ac.method === 'enumerate' ? 'enumerate gate' : 'after-commit criterion'}: ${r.verdict})`);
      else if (ac.method === 'after-commit') afterPassed.push({ index: ac.index, verdict: 'PASS', evidence: `exit 0 on ${state.branch} at ${p.head.slice(0, 12)} after the pick (log: ${path.relative(ctx.root, r.log)})` });
      continue;
    }
    const seen = logged.some((x) => x.agent === 'ac-verifier' && x.ac_index === ac.index && (!fresh || x.ts <= last.returns_through));
    if (!fresh || !seen) { unverified.push(`AC${ac.index}`); continue; }
    const r = results.get(ac.index);
    if (!r || r.verdict !== 'PASS') failing.push(`AC${ac.index} (${r ? r.verdict : 'no verdict'})`);
  }
  if (unverified.length && !failing.length) return refuse(`${unverified.join(', ')} of ${id} not verified on ${state.branch} since the pick: run the AC verification procedure with cwd ${real(root)}, sir verify record ${id} --from-log, then this again`);
  if (failing.length) {
    git(root, ['reset', '-q', '--keep', p.prev]);
    delete state.reverify;
    const rs = work.getRunState(ctx, id) || {};
    return requeue(ctx, root, slug, state, id, rs, `${failing.join(', ')} failed on ${state.branch} after the pick`);
  }
  if (afterPassed.length) verify.recordAfterCommit(ctx, id, { results: afterPassed, commit: p.head }, new Date().toISOString().slice(0, 10));
  delete state.reverify;
  if (p.appends_merged) state.appends_merged = { ...(state.appends_merged || {}), [id]: p.appends_merged };
  if (!state.integrated.includes(id)) state.integrated = [...state.integrated, id];
  if (!(state.reverified || []).includes(id)) state.reverified = [...(state.reverified || []), id];
  writeState(ctx, slug, state);
  work.setRunState(ctx, id, { integrated_as: p.head });
  return { ok: true, id, head: p.head, integrated: true };
}

// Every configured check but checks.setup, in the main checkout.
function integrationChecks(ctx, root) {
  const checks = require('./checks');
  const configured = ctx.config.checks || {};
  if (!Object.keys(configured).filter((n) => n !== checks.RESERVED).length) return [];
  // A pick can add the project's first lockfile (a scaffold) or change it; the checks need it installed (lib/deps.js).
  try { require('./deps').ensure(ctx); } catch { /* the checks report what is missing */ }
  return checks.runWithBaseline({ root, cwd: root, runsDir: ctx.runs, configured, resources: ctx.config.check_resources || {}, names: ['all'] });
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
  const after = (t.parsed ? t.parsed.acceptance_criteria : []).filter((a) => a.after === 'commit' && a.enumerate);
  if (!files.length) {
    const head = repo.headCommit(top);
    if (rs.commit && rs.commit === head) return afterCommit(ctx, id, top, head, after, { ok: true, committed: false, commit: head, ...base, left_out: leftOut });
    // A commit made before its sha was recorded (an interrupted run): the task's own message at HEAD.
    if (head && git(top, ['log', '-1', '--format=%s']).out === message) {
      work.setRunState(ctx, id, { commit: head });
      return afterCommit(ctx, id, top, head, after, { ok: true, committed: false, commit: head, recovered: true, ...base, left_out: leftOut });
    }
    return refuse(`nothing to commit in ${top} for ${id}`, { left_out: leftOut });
  }
  const c = git(top, ['commit', '-q', '-m', message]);
  if (c.code !== 0) return refuse(`git commit failed: ${c.err || c.out}`);
  const commit = repo.headCommit(top);
  work.setRunState(ctx, id, { commit });
  return afterCommit(ctx, id, top, commit, after, { ok: true, committed: true, commit, ...base, files, left_out: leftOut });
}

// The criteria marked `- after: commit` test a committed revision (`make ci-local`), so they run here, on the task's
// commit, in its checkout, the way enumerate gates run (exit 0 = PASS). All PASS: recorded as verified (acs.json,
// the contract's stamp, the receipt). Any other verdict: recorded, then the commit is undone with its changes kept
// (`git reset --soft`), and the task goes back to implementing to fix the code and commit again. A commit whose
// after-commit criteria already passed is not checked twice.
function afterCommit(ctx, id, top, commit, acs, res) {
  if (!acs.length) return res;
  const rs = work.getRunState(ctx, id) || {};
  if (rs.after_commit_passed && rs.after_commit_passed === commit) return { ...res, after_commit: [], after_commit_passed: commit };
  const checks = require('./checks');
  const runs = acs.map((ac) => {
    const r = checks.enumerate({ command: ac.enumerate, cwd: top, logsDir: path.join(ctx.runs, 'logs'), label: `${id}-ac${ac.index}-after-commit` });
    return { index: ac.index, ok: r.verdict === 'PASS', verdict: r.verdict, exit_code: r.exit_code, log: path.relative(ctx.root, r.log), output_tail: r.summary };
  });
  const date = new Date().toISOString().slice(0, 10);
  const evidence = (r) => `${r.verdict === 'PASS' ? 'exit 0' : `exit ${r.exit_code}`} on commit ${commit.slice(0, 12)} (log: ${r.log})${r.ok ? '' : `: ${r.output_tail.slice(-5).join(' | ')}`}`;
  require('./verify').recordAfterCommit(ctx, id, { results: runs.map((r) => ({ index: r.index, verdict: r.verdict, evidence: evidence(r) })), commit }, date);
  receipt.afterCommit(ctx, id, runs.map((r) => ({ index: r.index, verdict: r.verdict })));
  const out = runs.map(({ index, ok, output_tail }) => ({ index, ok, output_tail }));
  const failed = runs.filter((r) => !r.ok);
  if (!failed.length) {
    work.setRunState(ctx, id, { after_commit_passed: commit });
    return { ...res, after_commit: out };
  }
  const names = failed.map((r) => `AC${r.index}`).join(', ');
  // Undo only the task's own commit: HEAD is it, and it has a parent. The changes stay, staged.
  const undo = repo.headCommit(top) === commit && git(top, ['rev-parse', '--verify', '--quiet', `${commit}^`]).code === 0
    ? git(top, ['reset', '-q', '--soft', `${commit}^`]) : { code: 1, err: 'HEAD is not the task commit' };
  const undone = undo.code === 0;
  const note = `${names} failed after the commit${undone ? '; the commit was undone, the changes kept' : `; the commit could not be undone: ${undo.err || undo.out}`}`;
  // A failure here is a failing criterion like any other: it counts toward verify.repair_cap (skills/_shared/repair-loop.md).
  const attempts = (Number.isInteger(rs.attempts) ? rs.attempts : 0) + 1;
  const cap = (ctx.config.verify && Number.isInteger(ctx.config.verify.repair_cap)) ? ctx.config.verify.repair_cap : 3;
  const exhausted = attempts > cap;
  work.setRunState(ctx, id, { step: 'implementing', note, after_commit_passed: null, attempts, ...(undone ? { commit: null } : {}) });
  const next = exhausted
    ? `out of repair attempts (${attempts - 1} of verify.repair_cap ${cap} used): stop and write the exhaustion report (skills/_shared/exhaustion-report.md)`
    : `Fix the code so ${names} pass${failed.length > 1 ? '' : 'es'} on a commit, re-run the checks, then commit again (sir task finish … --commit); repair attempt ${attempts} of ${cap}`;
  return refuse(`${id}: ${note}. ${next}`, {
    id, worktree: top, commit: undone ? null : commit, undone, after_commit: out, attempts, repair_cap: cap, ...(exhausted ? { exhausted: true } : {}),
  });
}

module.exports = {
  NEXT, MAX_PARALLEL, start, status, sync, selectBatch, hotFiles, hotAppend, appendMerge, appendShapes, batchCheck, parallelStats, parallelReset, parallelLines, assume, mark, stop, resume, budget, integrate, reverify, commitTask,
  readState, statePath, forBranch, assumptions, assumptionLines, hooksTraced,
};
