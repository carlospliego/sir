'use strict';
// Review engine bookkeeping: scope, roster, findings, validation, report, ledger.
// Specialists and validators are agents; this module never judges a finding itself.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const yaml = require('./yaml');
const schema = require('./schema');
const glob = require('./glob');
const repo = require('./repo');
const gitinfo = require('./gitinfo');
const checks = require('./checks');

const kits = require('./kits');

const SEV = ['info', 'low', 'medium', 'high', 'critical'];
// Domain-neutral exclusions; the active kit adds its own (`review.exclude` globs: build output, lockfiles, …).
const EXCLUDE = [/^\.sir\//, /^\.claude\/worktrees\//, /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|tgz|jar|woff2?|ttf|eot|mp4|mov|epub|docx)$/i];

const defaultKit = () => kits.load(null, kits.DEFAULT_ID);

// The active kit for a working directory (worktrees resolve to the main checkout's config).
function kitFor(cwd) {
  const root = repo.mainRoot(cwd) || cwd;
  try {
    const loaded = require('./config').load(root, { strict: false });
    return kits.active(loaded ? loaded.root : null, loaded ? loaded.config : null);
  } catch { return defaultKit(); }
}

function listProfiles(kit = defaultKit()) {
  const dir = kits.reviewDirs(kit).profiles;
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.yaml')).map((f) => f.replace(/\.yaml$/, '')).sort();
}

function loadProfile(id, kit = defaultKit()) {
  const dirs = kits.reviewDirs(kit);
  const file = path.join(dirs.profiles, `${id}.yaml`);
  if (!/^[a-z][a-z0-9-]*$/.test(String(id)) || !fs.existsSync(file)) throw new Error(`unknown review profile "${id}" for kit ${kit.id} (available: ${listProfiles(kit).join(', ') || 'none'})`);
  const p = yaml.parse(fs.readFileSync(file, 'utf8'));
  p.specialists = p.specialists || [];
  for (const s of p.specialists) s.brief = path.join(dirs.specialists, id, `${s.id}.md`);
  return p;
}

// A profile's `roster_command` prints more specialists as JSON (a roster that lives in the user's
// repo, e.g. reviewers configured per project). Briefs are repo-relative; ids must not collide.
function rosterFrom(profile, root) {
  if (!profile.roster_command) return [];
  const r = spawnSync('sh', ['-c', profile.roster_command], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`roster_command failed: ${(r.stderr || r.stdout || '').trim().split('\n')[0]}`);
  let list;
  try { list = JSON.parse(r.stdout); } catch { throw new Error('roster_command must print a JSON array of specialists'); }
  if (!Array.isArray(list)) throw new Error('roster_command must print a JSON array of specialists');
  return list.map((s, i) => {
    if (!s || !/^[a-z][a-z0-9-]*$/.test(String(s.id)) || !s.title || !s.brief) throw new Error(`roster_command entry ${i + 1} needs id (kebab-case), title and brief`);
    if (profile.specialists.some((x) => x.id === s.id)) throw new Error(`roster_command entry "${s.id}" duplicates a profile specialist`);
    const brief = path.resolve(root, s.brief);
    if (!fs.existsSync(brief)) throw new Error(`roster_command entry "${s.id}": brief ${s.brief} not found`);
    return { categories: [], proof: 'the passage quoted', ...s, brief };
  });
}

function included(f, work, documents = false, exclude = []) {
  if (f.startsWith(`${work}/`)) return documents && /\.(md|json|ya?ml|txt)$/.test(f);
  return !EXCLUDE.some((re) => re.test(f)) && !exclude.some((g) => glob.match(g, f));
}

// Resolve the files to review. kind: diff (default) | all | paths | task
function scope({ cwd, kind = 'diff', paths = [], base = null, defaultBranch = 'main', work = 'work', documents = false, exclude = (defaultKit().review || {}).exclude || [] }) {
  let files = [];
  let resolvedBase = base;
  if (kind === 'all') {
    files = (repo.git(cwd, ['ls-files']) || '').split('\n').filter(Boolean);
  } else if (kind === 'paths') {
    const all = (repo.git(cwd, ['ls-files', '--cached', '--others', '--exclude-standard']) || '').split('\n').filter(Boolean);
    files = all.filter((f) => paths.some((p) => f === p || f.startsWith(p.replace(/\/?$/, '/')) || glob.match(p, f)));
  } else {
    if (!resolvedBase) {
      const branch = repo.currentBranch(cwd);
      resolvedBase = branch && branch !== defaultBranch ? repo.git(cwd, ['merge-base', 'HEAD', defaultBranch]) : null;
      if (!resolvedBase) resolvedBase = repo.git(cwd, ['rev-parse', 'HEAD']);
    }
    files = gitinfo.changedFiles(cwd, resolvedBase, { work });
  }
  files = [...new Set(files)].filter((f) => included(f, work, documents, exclude) && fs.existsSync(path.join(cwd, f))).sort();
  return { kind, base: resolvedBase, files };
}

function signalsFor(profile, files) {
  const out = {};
  for (const [name, globs] of Object.entries(profile.stack_signals || {})) {
    const hits = files.filter((f) => globs.some((g) => glob.match(g, f)));
    if (hits.length) out[name] = hits.slice(0, 5);
  }
  return out;
}

function roster(profile, files, { lite = null, extra = [] } = {}) {
  const signals = signalsFor(profile, files);
  const useLite = lite === true || (lite == null && profile.lite && files.length <= (profile.lite_auto_max_files || 0));
  let chosen;
  if (useLite) chosen = profile.specialists.filter((s) => profile.lite.includes(s.id));
  else if (profile.baseline) {
    chosen = profile.specialists.filter((s) => profile.baseline.includes(s.id) || (s.signals || []).some((sig) => signals[sig]));
  } else chosen = profile.specialists;
  const skipped = profile.specialists.filter((s) => !chosen.includes(s)).map((s) => ({ id: s.id, why: useLite ? 'lite mode' : `no ${(s.signals || []).join('/')} files in scope` }));
  // Stack-pack specialists (already filtered to packs that apply to the scope).
  for (const s of extra) {
    if (chosen.some((c) => c.id === s.id)) continue;
    if (useLite && !s.lite) { skipped.push({ id: s.id, why: `lite mode (pack ${s.pack})` }); continue; }
    chosen = [...chosen, s];
  }
  return { lite: useLite, signals, specialists: chosen, skipped };
}

function availablePrepass(profile, files, cwd) {
  return (profile.prepass || []).map((t) => {
    const present = spawnSync('sh', ['-c', `command -v ${t.detect}`], { encoding: 'utf8' }).status === 0;
    const matched = t.when ? files.filter((f) => t.when.some((g) => glob.match(g, f))) : files;
    const rootMatch = t.when ? t.when.some((g) => !g.includes('*') && fs.existsSync(path.join(cwd, g))) : true;
    const relevant = !t.when || matched.length > 0 || rootMatch;
    return { name: t.name, available: present, relevant, run: t.run, matched };
  });
}

function runId() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function runDir(runsRoot, profile, id) { return path.join(runsRoot, 'review', profile, id); }
function ledgerPath(runsRoot, profile) { return path.join(runsRoot, 'review', profile, 'known-findings.jsonl'); }

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

function writeJsonl(file, rows) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
}

// Rough cost estimate (tokens) so the user can confirm before a fan-out.
function estimate(profileObj, rost, files, cwd) {
  let bytes = 0;
  for (const f of files) { try { bytes += fs.statSync(path.join(cwd, f)).size; } catch { /* gone */ } }
  const fileTokens = Math.min(Math.round(bytes / 4), 150000);
  const passes = rost.specialists.reduce((n, s) => n + (s.loop ? Math.min(2, profileObj.max_passes || 2) : 1), 0);
  const specialistTokens = passes * (fileTokens + 12000);
  const validatorTokens = 6 * 9000;
  return { files: files.length, approx_input_tokens: specialistTokens + validatorTokens, specialist_runs: passes };
}

// Chunked specialists read in pieces sized to a share of the context window (never one fixed
// token count): files are packed in order until the budget or the entry's chunk_size is reached.
function chunkPlan(context = {}) {
  const windowTokens = context.window_tokens || require('./context').FALLBACK_WINDOW;
  return { budget_tokens: Math.floor(windowTokens * (context.chunk_share || 0.25)), max_files: context.chunk_max_files || null };
}

function init({ cwd, runsRoot, profileId, kind, paths, base, lite, defaultBranch, work, kit = kitFor(cwd), context = {} }) {
  const plan = chunkPlan(context);
  const profile = loadProfile(profileId, kit);
  profile.specialists = [...profile.specialists, ...rosterFrom(profile, require('./repo').mainRoot(cwd) || cwd)];
  if (!profile.specialists.length) throw new Error(`the ${profileId} profile has no specialists`);
  const sc = scope({ cwd, kind, paths, base, defaultBranch, work, documents: !!profile.documents, exclude: (kit.review || {}).exclude || [] });
  if (profile.documents && kind !== 'paths') throw new Error(`the ${profileId} profile reviews documents: pass --paths (or --spec <slug>)`);
  const extra = require('./packs').reviewSpecialists(require('./repo').mainRoot(cwd) || cwd, profileId, sc.files);
  const rost = roster(profile, sc.files, { lite, extra });
  // An identical run made moments ago that nothing has written to yet is that review: return it (an
  // agent re-running init to see more of its output left empty duplicate runs).
  const profDir = path.join(runsRoot, 'review', profileId);
  const ids = rost.specialists.map((s) => s.id).join(',');
  for (const d of (fs.existsSync(profDir) ? fs.readdirSync(profDir) : []).filter((x) => /^\d/.test(x)).sort().reverse().slice(0, 3)) {
    const files = fs.readdirSync(path.join(profDir, d));
    if (files.length !== 1 || files[0] !== 'run.json') continue;
    try {
      const prev = JSON.parse(fs.readFileSync(path.join(profDir, d, 'run.json'), 'utf8'));
      if (Date.now() - Date.parse(prev.created) < 30 * 60e3 && JSON.stringify(prev.scope) === JSON.stringify(sc) && prev.lite === rost.lite && prev.specialists.map((s) => s.id).join(',') === ids) return { ...prev, reused: true };
    } catch { /* not a run */ }
  }
  // Run ids are timestamps; two runs in the same second get a numeric suffix (never share a dir).
  const stamp = runId();
  let id = stamp;
  fs.mkdirSync(path.join(runsRoot, 'review', profileId), { recursive: true });
  for (let n = 2; ; n++) {
    try { fs.mkdirSync(runDir(runsRoot, profileId, id)); break; } catch (e) { if (e.code !== 'EEXIST') throw e; id = `${stamp}-${n}`; }
  }
  const dir = runDir(runsRoot, profileId, id);
  const known = readJsonl(ledgerPath(runsRoot, profileId));
  const meta = {
    run_id: id, profile: profileId, created: new Date().toISOString(), cwd, scope: sc,
    lite: rost.lite, signals: rost.signals,
    kit: kit.id,
    judge: (kit.verify || {}).judge || 'evidence',
    specialists: rost.specialists.map((s) => ({ id: s.id, title: s.title, categories: s.categories, proof: s.proof, loop: !!s.loop, brief: s.brief, ...(s.pack ? { pack: s.pack } : {}), ...(s.agent ? { agent: s.agent } : {}), ...(s.model ? { model: s.model } : {}), ...(s.chunk_size ? { chunk_size: plan.max_files ? Math.min(plan.max_files, s.chunk_size) : s.chunk_size, chunk_budget_tokens: plan.budget_tokens, chunk_glob: s.chunk_glob || null } : {}) })),
    skipped: rost.skipped,
    prepass: availablePrepass(profile, sc.files, cwd),
    max_passes: profile.max_passes || 3,
    validators: profile.validators,
    known_root_issues: known.map((k) => k.root_issue),
    estimate: estimate(profile, rost, sc.files, cwd),
  };
  fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify(meta, null, 2) + '\n');
  return meta;
}

function loadRun(runsRoot, profileId, id) {
  const dir = runDir(runsRoot, profileId, id);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'run.json'), 'utf8'));
  return { dir, meta };
}

function latestRun(runsRoot, profileId) {
  const d = path.join(runsRoot, 'review', profileId);
  if (!fs.existsSync(d)) return null;
  const ids = fs.readdirSync(d).filter((x) => /^\d{8}-\d{6}(-\d+)?$/.test(x))
    .sort((a, b) => a.slice(0, 15).localeCompare(b.slice(0, 15)) || (parseInt(a.slice(16) || '1', 10) - parseInt(b.slice(16) || '1', 10)));
  return ids.length ? ids[ids.length - 1] : null;
}

function prepass({ runsRoot, profileId, id, timeoutSec = 300 }) {
  const { dir, meta } = loadRun(runsRoot, profileId, id);
  const results = [];
  for (const t of meta.prepass) {
    if (!t.available || !t.relevant) { results.push({ name: t.name, result: 'skipped', reason: t.available ? 'not relevant to scope' : 'not installed' }); continue; }
    const files = (t.run.includes('{files}') ? meta.scope.files : t.matched).map((f) => `'${f.replace(/'/g, "'\\''")}'`).join(' ');
    const cmd = t.run.replace('{files}', files).replace('{matched}', t.matched.map((f) => `'${f}'`).join(' '));
    const r = checks.run({ name: `prepass-${t.name}`, command: cmd, cwd: meta.cwd, logsDir: dir, timeoutSec });
    results.push({ name: t.name, result: r.result === 'pass' ? 'clean' : r.result === 'fail' ? 'issues' : r.result, log: r.log, summary: r.summary.slice(0, 25) });
  }
  fs.writeFileSync(path.join(dir, 'prepass.json'), JSON.stringify(results, null, 2) + '\n');
  return results;
}

// Store one specialist pass. Returns validation errors (orchestrator re-asks) and new root issues.
function addFindings({ runsRoot, profileId, id, ret }) {
  const { dir, meta } = loadRun(runsRoot, profileId, id);
  const errors = schema.checkDef('returns', 'review-specialist', ret);
  if (errors.length) return { ok: false, errors };
  const spec = meta.specialists.find((s) => s.id === ret.specialist);
  if (!spec) return { ok: false, errors: [`specialist "${ret.specialist}" is not on this run's roster`] };
  // Kits that judge by quote: every finding's evidence must be verbatim in its file (a tool checks).
  if (meta.judge === 'quote') {
    const bad = ret.findings.map((f) => ({ f, qc: require('./quote').check({ cwd: meta.cwd, file: f.file, line: f.line_range ? f.line_range[0] : null, quote: f.evidence, window: 5 }) })).filter((x) => !x.qc.ok);
    if (bad.length) return { ok: false, errors: bad.map((x) => `finding "${x.f.title}": ${x.qc.reason} — copy the passage exactly`) };
  }
  const file = path.join(dir, `${spec.id}.findings.jsonl`);
  const prev = readJsonl(file);
  const known = new Set(prev.map((f) => f.root_issue));
  const pass = ret.pass || (prev.length ? Math.max(...prev.map((f) => f.pass || 1)) + 1 : 1);
  let n = prev.length;
  const added = [];
  for (const f of ret.findings) {
    const existing = prev.find((p) => p.root_issue === f.root_issue);
    if (existing) { existing.hit_count = (existing.hit_count || 1) + 1; continue; }
    const finding = { id: `F-${spec.id}-${++n}`, profile: profileId, specialist: spec.id, source: f.source || 'llm', hit_count: 1, ...f };
    delete finding.pass;
    const e = schema.check('finding', finding);
    if (e.length) return { ok: false, errors: e };
    finding.pass = pass;
    prev.push(finding);
    added.push(finding.id);
  }
  writeJsonl(file, prev);
  const covFile = path.join(dir, `${spec.id}.coverage.jsonl`);
  const cov = readJsonl(covFile);
  for (const c of ret.coverage) {
    const rec = { specialist: spec.id, ...c };
    const i = cov.findIndex((x) => x.category === c.category);
    if (i >= 0) cov[i] = rec; else cov.push(rec);
  }
  writeJsonl(covFile, cov);
  if (ret.handoff || ret.chunk) {
    const hf = path.join(dir, `${spec.id}.handoff.json`);
    const h = fs.existsSync(hf) ? JSON.parse(fs.readFileSync(hf, 'utf8')) : { chunks_done: [] };
    if (ret.chunk) h.chunks_done = [...new Set([...h.chunks_done, ret.chunk[0]])];
    if (ret.handoff) h.handoff = ret.handoff;
    fs.writeFileSync(hf, JSON.stringify(h, null, 2) + '\n');
  }
  const newRoot = ret.findings.filter((f) => !known.has(f.root_issue)).length;
  const passes = Math.max(...prev.map((f) => f.pass || 1), pass);
  const dry = pass > 1 && newRoot === 0;
  return { ok: true, specialist: spec.id, pass, added, new_root_issues: newRoot, total: prev.length, loop_done: !spec.loop || dry || passes >= meta.max_passes };
}

function allFindings(dir, meta) {
  return meta.specialists.flatMap((s) => readJsonl(path.join(dir, `${s.id}.findings.jsonl`)));
}

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'is', 'are', 'it', 'its', 'with', 'by', 'from', 'that', 'this', 'when', 'all', 'one', 'not', 'no', 'be']);
function words(s) { return new Set(String(s).toLowerCase().split(/[^a-z0-9_+]+/).filter((w) => w.length > 1 && !STOP.has(w))); }
function jaccard(a, b) { const A = words(a); const B = words(b); const i = [...A].filter((x) => B.has(x)).length; return i / (A.size + B.size - i || 1); }
function overlaps(a, b) {
  if (!a.line_range || !b.line_range) return false;
  return a.line_range[0] <= b.line_range[1] && b.line_range[0] <= a.line_range[1];
}
// Same defect reported by two lenses under different slugs: same file, overlapping lines, similar title.
function sameDefect(a, b) { return a.file === b.file && overlaps(a, b) && jaccard(a.title, b.title) >= 0.25; }

// Cross-specialist dedupe by root_issue + file (and near-duplicates); split into new vs already-known (ledger).
function consolidate({ runsRoot, profileId, id }) {
  const { dir, meta } = loadRun(runsRoot, profileId, id);
  const all = allFindings(dir, meta);
  const byKey = new Map();
  for (const f of all) {
    let key = `${f.root_issue}|${f.file}`;
    if (!byKey.has(key)) {
      const near = [...byKey.entries()].find(([, m]) => m.specialist !== f.specialist && sameDefect(m, f));
      if (near) key = near[0];
    }
    const cur = byKey.get(key);
    if (!cur) byKey.set(key, { ...f, also_reported_by: [] });
    else {
      cur.hit_count = (cur.hit_count || 1) + (f.hit_count || 1);
      cur.also_reported_by.push(f.specialist);
      if (SEV.indexOf(f.severity) > SEV.indexOf(cur.severity)) cur.severity = f.severity;
    }
  }
  const ledger = readJsonl(ledgerPath(runsRoot, profileId));
  // Known = reported by an earlier run; this run's own report (consolidate re-run after it) never hides its findings.
  const knownKeys = new Set(ledger.filter((k) => k.first_seen_run !== id).map((k) => `${k.root_issue}|${k.file}`));
  const merged = [...byKey.values()];
  const fresh = merged.filter((f) => !knownKeys.has(`${f.root_issue}|${f.file}`));
  const proofs = Object.fromEntries(meta.specialists.map((s) => [s.id, s.proof]));
  const toValidate = fresh.map((f) => ({
    id: f.id, severity: f.severity, specialist: f.specialist, category: f.category, title: f.title, file: f.file,
    line_range: f.line_range, evidence: f.evidence, impact: f.impact, exploit: f.exploit,
    proof_standard: proofs[f.specialist], validators_needed: (meta.validators || {})[f.severity] || 1,
  }));
  // Known findings: re-check that the evidence is still present (fixed-string, inside the scope root).
  const carried = ledger.map((k) => {
    const p = path.join(meta.cwd, k.file);
    let status = 'unknown';
    if (fs.existsSync(p) && k.evidence_snippet) status = fs.readFileSync(p, 'utf8').includes(k.evidence_snippet) ? 'still-present' : 'resolved';
    else if (!fs.existsSync(p)) status = 'resolved-file-removed';
    else if (!k.evidence_snippet) status = 'unknown';
    return { ...k, status };
  });
  fs.writeFileSync(path.join(dir, 'consolidated.json'), JSON.stringify({ merged, to_validate: toValidate.map((t) => t.id), carried }, null, 2) + '\n');
  // Each finding to validate goes in its own file: a validator reads it there, so the orchestrator never
  // carries every finding's evidence (and every vote) through its own context.
  const vdir = path.join(dir, 'validate');
  fs.mkdirSync(vdir, { recursive: true });
  const rel = (p) => path.relative(meta.cwd, p);
  const items = toValidate.map((t) => { const file = path.join(vdir, `${t.id}.json`); fs.writeFileSync(file, JSON.stringify(t, null, 2) + '\n'); return { id: t.id, severity: t.severity, title: t.title, validators_needed: t.validators_needed, finding_file: rel(file) }; });
  return { to_validate: items, votes_needed: items.reduce((n, t) => n + t.validators_needed, 0), duplicates_merged: all.length - merged.length, known_suppressed: merged.length - fresh.length, carried };
}

function validate({ runsRoot, profileId, id, votes }) {
  const { dir } = loadRun(runsRoot, profileId, id);
  const errs = [];
  for (const v of votes) for (const e of schema.checkDef('returns', 'review-validator', v)) errs.push(`${v.finding_id || '?'}: ${e}`);
  if (errs.length) return { ok: false, errors: errs };
  // Append-only, one write per call: validators record their own votes, side by side.
  if (votes.length) fs.appendFileSync(path.join(dir, 'validation.jsonl'), votes.map((v) => JSON.stringify({ ...v, at: new Date().toISOString() })).join('\n') + '\n');
  return { ok: true, recorded: votes.length };
}

const brief = (f) => ({ id: f.id, severity: f.severity, category: f.category, title: f.title, file: f.file, line_range: f.line_range, specialist: f.specialist });

function report({ runsRoot, profileId, id }) {
  const { dir, meta } = loadRun(runsRoot, profileId, id);
  const consolidated = JSON.parse(fs.readFileSync(path.join(dir, 'consolidated.json'), 'utf8'));
  const votes = readJsonl(path.join(dir, 'validation.jsonl'));
  const findings = consolidated.merged.filter((f) => consolidated.to_validate.includes(f.id));
  const upheld = [];
  const rejected = [];
  const unvalidated = [];
  for (const f of findings) {
    const v = votes.filter((x) => x.finding_id === f.id);
    const need = (meta.validators || {})[f.severity] || 1;
    // Short of its votes (a validator crashed or never recorded) is unvalidated, never decided on fewer.
    if (v.length < need) { unvalidated.push(f); continue; }
    const yes = v.filter((x) => x.upheld).length;
    const ok = yes * 2 > v.length;
    const sevVotes = v.filter((x) => x.upheld && x.severity).map((x) => x.severity);
    const finalSev = sevVotes.length ? sevVotes.sort((a, b) => SEV.indexOf(a) - SEV.indexOf(b))[Math.floor(sevVotes.length / 2)] : f.severity;
    const rec = { ...f, severity: ok ? finalSev : f.severity, validator: { upheld: ok, votes: `${yes}/${v.length}`, proof: (v.find((x) => x.upheld === ok) || v[0]).proof } };
    (ok ? upheld : rejected).push(rec);
    if (v.length < need) rec.validator.note = `only ${v.length}/${need} validator votes`;
  }
  upheld.sort((a, b) => SEV.indexOf(b.severity) - SEV.indexOf(a.severity));
  // Coverage completeness: denominator = every category owned by the roster.
  const owned = meta.specialists.flatMap((s) => s.categories.map((c) => ({ specialist: s.id, category: c })));
  const cov = meta.specialists.flatMap((s) => readJsonl(path.join(dir, `${s.id}.coverage.jsonl`)));
  const checked = owned.filter((o) => cov.some((c) => c.specialist === o.specialist && c.category === o.category && c.status.startsWith('checked'))).length;
  const completeness = owned.length ? Math.round((checked / owned.length) * 100) : 100;
  const profile = loadProfile(profileId, kitFor(meta.cwd));
  const blocking = upheld.filter((f) => (profile.block_on || []).includes(f.severity));
  // What a gate revises (revise_on, default block_on); only blocking findings make the gate review again.
  const reviseOn = profile.revise_on || profile.block_on || [];
  const revise = upheld.filter((f) => reviseOn.includes(f.severity) || blocking.includes(f));
  const recommendation = blocking.length ? 'block' : upheld.some((f) => f.severity === 'medium') ? 'fix-before-merge' : 'ok';
  writeJsonl(path.join(dir, 'upheld.jsonl'), upheld);
  writeJsonl(path.join(dir, 'rejected-by-validator.jsonl'), rejected);

  // Ledger: upheld findings become known, so re-reviews do not repeat them.
  const lp = ledgerPath(runsRoot, profileId);
  const ledger = readJsonl(lp);
  const keys = new Set(ledger.map((k) => `${k.root_issue}|${k.file}`));
  for (const f of upheld) {
    if (keys.has(`${f.root_issue}|${f.file}`)) continue;
    const snippet = String(f.evidence).split('\n').map((l) => l.trim()).filter((l) => l.length >= 8).sort((a, b) => b.length - a.length)[0] || String(f.evidence).trim();
    ledger.push({ root_issue: f.root_issue, file: f.file, title: f.title, severity: f.severity, first_seen_run: id, evidence_snippet: snippet.slice(0, 200) });
  }
  writeJsonl(lp, ledger);

  const md = renderReport({ meta, upheld, rejected, unvalidated, carried: consolidated.carried, completeness, recommendation, cov, owned });
  const out = path.join(dir, 'REVIEW-REPORT.md');
  fs.writeFileSync(out, md);
  // Stable paths for humans, /sir:ship and graders.
  fs.writeFileSync(path.join(runsRoot, 'review', profileId, 'LATEST-REPORT.md'), md);
  writeJsonl(path.join(runsRoot, 'review', profileId, 'LATEST-upheld.jsonl'), upheld);
  return {
    report: out, recommendation, completeness_pct: completeness,
    block_on: profile.block_on || [],
    blocking: blocking.map(brief),
    revise_on: reviseOn,
    revise: revise.map(brief),
    counts: Object.fromEntries(SEV.slice().reverse().map((s) => [s, upheld.filter((f) => f.severity === s).length])),
    upheld: upheld.length, rejected: rejected.length, unvalidated: unvalidated.map((f) => f.id),
    carried_still_present: consolidated.carried.filter((c) => c.status === 'still-present').length,
  };
}

function renderReport({ meta, upheld, rejected, unvalidated, carried, completeness, recommendation, cov, owned }) {
  const L = [];
  L.push(`# ${meta.profile === 'security' ? 'Security' : 'Code'} review — ${meta.run_id}`, '');
  L.push(`**Recommendation: ${recommendation.toUpperCase()}** · ${upheld.length} validated finding(s) · coverage ${completeness}% · scope: ${meta.scope.kind} (${meta.scope.files.length} files${meta.scope.base ? `, base ${String(meta.scope.base).slice(0, 10)}` : ''})${meta.lite ? ' · lite' : ''}`, '');
  L.push('Every finding below was upheld by an independent validator against its category\'s proof standard. Unvalidated findings are never listed as findings.', '');
  if (!upheld.length) L.push('_No validated findings._', '');
  for (const f of upheld) {
    const lr = f.line_range ? `:${f.line_range[0]}${f.line_range[1] !== f.line_range[0] ? `-${f.line_range[1]}` : ''}` : '';
    L.push(`### [${f.severity.toUpperCase()}] ${f.title} — \`${f.file}${lr}\``, '');
    L.push(`- **ID:** ${f.id} · **specialist:** ${f.specialist}${f.also_reported_by && f.also_reported_by.length ? ` (+${f.also_reported_by.join(', ')})` : ''} · **category:** ${f.category}${f.cwe ? ` · ${f.cwe}` : ''} · **confidence:** ${f.confidence}`);
    L.push('- **Evidence:**', '', '```', String(f.evidence).trim(), '```', '');
    if (f.impact) L.push(`- **Impact:** ${f.impact}`);
    if (f.exploit) L.push(`- **Exploit:** ${f.exploit}`);
    if (f.fix) L.push(`- **Suggested fix:** ${f.fix}`);
    L.push(`- **Validator (${f.validator.votes}):** ${f.validator.proof}${f.validator.note ? ` _(${f.validator.note})_` : ''}`, '');
  }
  const still = carried.filter((c) => c.status === 'still-present' || c.status === 'unknown');
  if (carried.length) {
    L.push('## Previously reported (ledger)', '');
    for (const c of carried) L.push(`- ${c.status === 'still-present' ? '⏳ still present' : c.status === 'unknown' ? '❓ unknown' : '✅ resolved'} — [${c.severity}] ${c.title} (\`${c.file}\`, first seen ${c.first_seen_run})`);
    L.push('');
    if (still.some((c) => c.status === 'unknown' && ['critical', 'high'].includes(c.severity))) L.push('_Unknown critical/high items could not be re-checked and are not assumed fixed._', '');
  }
  L.push('## Coverage', '', '| Specialist | Category | Status | Notes |', '|---|---|---|---|');
  for (const o of owned) {
    const c = cov.find((x) => x.specialist === o.specialist && x.category === o.category);
    L.push(`| ${o.specialist} | ${o.category} | ${c ? c.status : '**not reported**'} | ${c && c.limits ? c.limits.replace(/\|/g, '/') : ''} |`);
  }
  L.push('');
  if (meta.skipped.length) L.push(`**Not run:** ${meta.skipped.map((s) => `${s.id} (${s.why})`).join(', ')}`, '');
  const pre = meta.prepass.filter((p) => !p.available && p.relevant).map((p) => p.name);
  if (pre.length) L.push(`**Pre-pass tools not installed:** ${pre.join(', ')}`, '');
  if (unvalidated.length) L.push(`**Not validated (excluded):** ${unvalidated.map((f) => f.id).join(', ')}`, '');
  if (rejected.length) {
    L.push('## Considered and dropped', '');
    for (const f of rejected) L.push(`- ${f.id} [${f.severity}] ${f.title} (\`${f.file}\`) — validator ${f.validator.votes}: ${f.validator.proof}`);
    L.push('');
  }
  return L.join('\n');
}

// Chunked specialists read the scope files IN ORDER, chunk by chunk, carrying a handoff (e.g. a
// continuity ledger). The CLI keeps the handoff and the chunks done, so the pass survives compaction.
// A chunked specialist's starting handoff (e.g. a series' previous book's ledger), set before its first chunk.
function seed({ runsRoot, profileId, id, specialist, handoff }) {
  const c = chunks({ runsRoot, profileId, id, specialist });
  if (c.done) throw new Error(`${specialist} has already read ${c.done} chunk(s); seed it before its first`);
  const { meta } = loadRun(runsRoot, profileId, id);
  const hf = path.join(meta.cwd, c.handoff_file);
  const h = JSON.parse(fs.readFileSync(hf, 'utf8'));
  h.handoff = handoff;
  fs.writeFileSync(hf, JSON.stringify(h, null, 2) + '\n');
  return { ok: true, specialist, handoff_file: c.handoff_file };
}

function chunks({ runsRoot, profileId, id, specialist }) {
  const { dir, meta } = loadRun(runsRoot, profileId, id);
  const spec = meta.specialists.find((s) => s.id === specialist);
  if (!spec) throw new Error(`specialist "${specialist}" is not on this run's roster`);
  if (!spec.chunk_size) throw new Error(`specialist "${specialist}" is not chunked`);
  const hf = path.join(dir, `${spec.id}.handoff.json`);
  const h = fs.existsSync(hf) ? JSON.parse(fs.readFileSync(hf, 'utf8')) : { chunks_done: [] };
  // The plan is fixed on first use, so a revision that changes file sizes mid-pass cannot shift
  // chunk boundaries (which would skip or re-read files).
  if (!h.plan) {
    const files = meta.scope.files.filter((f) => !spec.chunk_glob || glob.match(spec.chunk_glob, f));
    const tokens = (f) => { try { return Math.ceil(fs.statSync(path.join(meta.cwd, f)).size / 4); } catch { return 0; } };
    const budget = spec.chunk_budget_tokens || Infinity;
    const plan = [];
    let cur = [];
    let size = 0;
    for (const f of files) {
      const t = tokens(f);
      if (cur.length && (cur.length >= spec.chunk_size || size + t > budget)) { plan.push({ files: cur, approx_tokens: size }); cur = []; size = 0; }
      cur.push(f);
      size += t;
    }
    if (cur.length) plan.push({ files: cur, approx_tokens: size });
    h.plan = plan;
    fs.writeFileSync(hf, JSON.stringify(h, null, 2) + '\n');
  }
  const list = h.plan.map((c) => c.files);
  const next = list.findIndex((c) => !h.chunks_done.includes(c[0]));
  return { specialist: spec.id, agent: spec.agent || 'sir:review-specialist', chunk_size: spec.chunk_size, budget_tokens: spec.chunk_budget_tokens || null, chunks: list, done: h.chunks_done.length, next: next < 0 ? null : { index: next, files: list[next], approx_tokens: h.plan[next].approx_tokens }, handoff_file: path.relative(meta.cwd, hf) };
}

// Profiles that have review runs on disk (any kit).
function runProfiles(runsRoot) {
  const d = path.join(runsRoot, 'review');
  return fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : [];
}

module.exports = { seed, chunkPlan, jaccard, sameDefect, listProfiles, loadProfile, kitFor, runProfiles, chunks, scope, roster, signalsFor, init, loadRun, latestRun, prepass, addFindings, consolidate, validate, report, ledgerPath, readJsonl, SEV };
