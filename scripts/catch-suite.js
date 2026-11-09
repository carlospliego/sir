#!/usr/bin/env node
'use strict';
// The catch suite (GAPS.md G1, plan v4 Phase 0): eval cases mirroring real catches, each with a bug-fixed
// twin, judged by scripts/eval-thresholds.js.
//
//   node scripts/catch-suite.js run [--runs 3] [--case <name>[,<name>|<prefix>*]] [--tag catch] [--out <file>] [-j 4]
//   node scripts/catch-suite.js select [--base main]      the case tags this branch's changes call for
//   node scripts/catch-suite.js gate [--base main] [--force]  select, run, judge, rerun once if asked, record; a gate
//                                                        whose guarded files are unchanged since it last passed is skipped
//   node scripts/catch-suite.js weekly                     every case, whatever changed (model drift, shared suite code)
//
// Cases run through scripts/e2e.js (a real headless session per run), not `claude plugin eval`: the eval sandbox
// cannot run git on macOS (the xcrun shim behind /usr/bin/git cannot write its cache), so sir's git-native
// hooks, gate, change sizing and review scope all see an empty repository there. The plugin runs from a copy of
// its tracked files outside this repository: loaded in place, an agent that changes into the plugin root lands
// in sir's own checkout and reads sir's own .sir/config.yaml.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const RESULTS = path.join(ROOT, 'evals', 'results');

// Which cases a change calls for: a branch touching any of these paths runs the cases with the tag.
const GATES = [
  {
    tag: 'catch',
    paths: [
      'agents/ac-verifier.md', 'agents/ac-refuter.md', 'skills/do/', 'skills/verify/', 'skills/_shared/ac-verification.md',
      'skills/_shared/conventions.md', 'lib/verify.js', 'lib/policy.js', 'lib/schema.js', 'schemas/returns.schema.json',
      'schemas/acs.schema.json', 'hooks/bin/return-validator.js', 'hooks/bin/policy-gate.js', 'hooks/hooks.json', 'bin/commands/verify.js',
      'evals/catch-', 'scripts/eval-scaffolds/pairs/', 'scripts/eval-thresholds.js', 'scripts/catch-suite.js', 'evals/thresholds.json',
    ],
  },
  {
    // Plan review and phase review: what verification structurally cannot catch (an AC weaker than its spec,
    // an interaction across tasks). About $1 a run, so only review changes pay for them per PR; the weekly run
    // (catch-suite.js weekly) covers changes to the shared suite code and model drift.
    tag: 'catch-review',
    paths: [
      'skills/review/', 'skills/plan/', 'agents/review-specialist.md', 'agents/review-validator.md', 'lib/review.js', 'bin/commands/review.js',
      'review/', 'schemas/finding.schema.json', 'evals/review-catch-', 'evals/plan-catch-', 'scripts/eval-scaffolds/pairs/review-',
    ],
  },
];

function select(files) {
  return GATES.filter((g) => files.some((f) => g.paths.some((p) => (p.endsWith('/') || p.endsWith('-') ? f.startsWith(p) : f === p)))).map((g) => g.tag);
}

// A hash of every tracked file a gate guards. Unchanged since that gate last passed, a re-run of pr-check
// skips it: the same code gives the same verdict, and the weekly run catches drift in the model itself.
function guardedHash(gateDef, files = null) {
  const list = (files || execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean))
    .filter((f) => gateDef.paths.some((p) => (p.endsWith('/') || p.endsWith('-') ? f.startsWith(p) : f === p))).sort();
  const h = require('crypto').createHash('sha256');
  for (const f of list) { h.update(f + '\0'); try { h.update(fs.readFileSync(path.join(ROOT, f))); } catch { h.update('missing'); } h.update('\0'); }
  return h.digest('hex');
}
// In the main checkout, so a pass recorded from one worktree counts in every other (scripts/base-ref.js).
const PASSES = require('./base-ref').passesFile(ROOT);
function readPasses() { try { return JSON.parse(fs.readFileSync(PASSES, 'utf8')); } catch { return {}; } }
function writePasses(p) { fs.mkdirSync(path.dirname(PASSES), { recursive: true }); fs.writeFileSync(PASSES, JSON.stringify(p, null, 2) + '\n'); }

function changedFiles(base) {
  const out = (args) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' }).stdout || '';
  const mb = out(['merge-base', base, 'HEAD']).trim() || base;
  return [...new Set([...out(['diff', '--name-only', mb]).split('\n'), ...out(['ls-files', '--others', '--exclude-standard']).split('\n')].filter(Boolean))];
}

// Tracked and untracked-but-not-ignored files, copied into a fresh directory outside the repository.
function copyPlugin() {
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'sir-plugin-copy-'));
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  for (const f of files) {
    const src = path.join(ROOT, f);
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) continue;
    fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true });
    fs.copyFileSync(src, path.join(dest, f));
    fs.chmodSync(path.join(dest, f), fs.statSync(src).mode);
  }
  return dest;
}

function flags(argv) {
  const f = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('-')) f[argv[i].replace(/^-+/, '')] = argv[i + 1] && !argv[i + 1].startsWith('-') ? argv[++i] : true;
  return f;
}

// The eval cases carrying a tag (from each prompt.md's tags), by name; a name list may use a trailing *.
function casesFor({ tag = 'catch', names = null } = {}) {
  const dir = path.join(ROOT, 'evals');
  const all = fs.readdirSync(dir).filter((c) => fs.existsSync(path.join(dir, c, 'prompt.md')));
  if (names) return all.filter((c) => names.some((n) => (n.endsWith('*') ? c.startsWith(n.slice(0, -1)) : c === n)));
  return all.filter((c) => (/^tags: \[(.*)\]$/m.exec(fs.readFileSync(path.join(dir, c, 'prompt.md'), 'utf8')) || [, ''])[1].split(',').map((t) => t.trim()).includes(tag));
}

function runEval({ runs = 3, cases = null, tag = 'catch', out, concurrency = 4 }) {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-eval-scaffolds.js')], { stdio: 'ignore' });
  const names = casesFor({ tag, names: cases });
  if (!names.length) throw new Error(`no eval case matches ${cases ? cases.join(',') : `tag ${tag}`}`);
  const copy = copyPlugin();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const args = [path.join(copy, 'scripts', 'e2e.js'), ...names, '--runs', String(runs), '--parallel', String(concurrency), '--model', 'sonnet', '--json', out];
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 });
  fs.rmSync(copy, { recursive: true, force: true });
  if (!fs.existsSync(out)) throw new Error(`e2e wrote no results (exit ${r.status}): ${(r.stderr || r.stdout || '').slice(-2000)}`);
  return out;
}

function thresholds(args) {
  return spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'eval-thresholds.js'), ...args], { encoding: 'utf8' });
}

function main(argv) {
  const [cmd, ...rest] = argv;
  const f = flags(rest);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  if (cmd === 'select') { console.log(JSON.stringify({ tags: select(changedFiles(f.base || require('./base-ref').baseRef(ROOT) || 'main')) })); return 0; }
  if (cmd === 'run') {
    const out = path.resolve(f.out || path.join(RESULTS, `catch-${stamp}.json`));
    runEval({ runs: Number(f.runs || 3), cases: f.case ? String(f.case).split(',') : null, tag: f.tag || 'catch', out, concurrency: Number(f.j || 4) });
    console.log(out);
    return 0;
  }
  if (cmd === 'gate') {
    const selected = select(changedFiles(f.base || require('./base-ref').baseRef(ROOT) || 'main'));
    if (!selected.length) { console.log(JSON.stringify({ ok: true, ran: false, reason: 'no change to a catch-suite path' })); return 0; }
    const passes = readPasses();
    const hashes = Object.fromEntries(selected.map((t) => [t, guardedHash(GATES.find((g) => g.tag === t))]));
    const tags = selected.filter((t) => f.force || passes[t] !== hashes[t]);
    const skipped = selected.filter((t) => !tags.includes(t));
    if (!tags.length) { console.log(JSON.stringify({ ok: true, ran: false, reason: `passed before on these exact files: ${skipped.join(', ')}` })); return 0; }
    const names = [...new Set(tags.flatMap((tag) => casesFor({ tag })))];
    const first = runEval({ runs: 3, cases: names, out: path.join(RESULTS, `catch-gate-${stamp}.json`) });
    const r = thresholds(['check', '--results', first]);
    let files = [first];
    // Exit 3: some case scored at or under the rerun mark; run just those once more, then judge all runs.
    if (r.status === 3) files = [first, runEval({ runs: 3, cases: JSON.parse(r.stdout).rerun, out: path.join(RESULTS, `catch-gate-${stamp}-rerun.json`) })];
    const final = thresholds(['check', '--results', files.join(','), '--record']);
    process.stdout.write(final.stdout);
    if (skipped.length) console.log(`(skipped, passed before on these exact files: ${skipped.join(', ')})`);
    if (final.status !== 0) return 1;
    for (const t of tags) passes[t] = hashes[t];
    writePasses(passes);
    return 0;
  }
  if (cmd === 'weekly') {
    // Every case of every gate, whatever changed: shared suite code and the model itself drift too (GAPS.md G17).
    const names = [...new Set(GATES.flatMap((g) => casesFor({ tag: g.tag })))];
    const out = runEval({ runs: 3, cases: names, out: path.join(RESULTS, `catch-weekly-${stamp}.json`) });
    const r = thresholds(['check', '--results', out, '--record']);
    process.stdout.write(r.stdout);
    return r.status === 0 ? 0 : 1;
  }
  console.error('usage: catch-suite.js run|select|gate [--force]|weekly');
  return 2;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { GATES, select, copyPlugin, casesFor, guardedHash };
