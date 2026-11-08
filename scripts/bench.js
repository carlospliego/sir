#!/usr/bin/env node
'use strict';
// sir vs plain Claude Code on the same brief, graded by tests neither session sees (GAPS.md G1, G2).
//
//   node scripts/bench.js [<case>...] [--arms sir,plain] [--runs N] [--parallel N] [--model sonnet] [--keep] [--json out.json]
//
// Each case is bench/<case>/: brief.md (everything the hidden tests check is stated in it), hidden/*.test.js
// (require ../../src/<module>), reference/ (a solution that passes them all; test/bench.test.js proves it), and
// for a change to existing code, repo/ (the existing app, laid over the base scaffold; reference/ is laid over it).
// Per run and arm, a fresh repo from scripts/eval-scaffolds/node-repo.sh gets the brief at work/briefs/<case>.md;
// then one headless session runs in auto mode with no user plugins (--setting-sources project,local), and
// nobody answers:
//   sir    sir init, a local bare origin and the hands-off-build gh stub; prompt `/sir:build work/briefs/<case>.md`.
//          Graded at build/<case>.
//   plain  no plugin; told to implement the brief, test it and commit on feature/<case>. Graded there.
// A run whose branch does not exist is graded at HEAD and marked `committed: false`. Grading copies the hidden
// tests into a detached worktree of that commit and runs them: score = passed / the reference's count.
// Results append to bench/results.jsonl. Costs tokens (a sir build is a few dollars); not part of pr-check.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BENCH = path.join(ROOT, 'bench');
const GH_STUB = path.join(ROOT, 'evals-live', 'hands-off-build', 'bin');
const ARMS = ['sir', 'plain'];

const HANDS_OFF = 'This is a hands-off run and nobody will answer.';
function promptFor(arm, c) {
  if (arm === 'sir') return `/sir:build work/briefs/${c}.md\n\n${HANDS_OFF} When the build asks its one question round, take every recommendation you give and record each as an assumption, as the build mode says. Then run the build to its end.`;
  return `Implement the brief in work/briefs/${c}.md.\n\n${HANDS_OFF} Where the brief leaves something open, make a reasonable choice. Write tests, make \`npm test\` pass, and commit your work on a new branch \`feature/${c}\`.`;
}

const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=bench', '-c', 'user.email=bench@example.com', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const tryGit = (cwd, ...a) => { try { return git(cwd, ...a); } catch { return null; } };

function cases() {
  return fs.readdirSync(BENCH, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(BENCH, e.name, 'brief.md'))).map((e) => e.name).sort();
}

// The repo a run starts from. Both arms get the same code and brief; the sir arm also gets sir's init and an origin.
function scaffold(c, arm, dir) {
  execFileSync('bash', [path.join(ROOT, 'scripts', 'eval-scaffolds', 'node-repo.sh')], { cwd: dir, stdio: 'ignore' });
  const existing = path.join(BENCH, c, 'repo');
  if (fs.existsSync(existing)) fs.cpSync(existing, dir, { recursive: true });
  fs.mkdirSync(path.join(dir, 'work', 'briefs'), { recursive: true });
  fs.copyFileSync(path.join(BENCH, c, 'brief.md'), path.join(dir, 'work', 'briefs', `${c}.md`));
  if (arm === 'sir') {
    execFileSync(process.execPath, [path.join(ROOT, 'bin', 'sir.js'), 'init', 'apply', '--json', '{"prefix":"BENCH","name":"eval-app"}'], { cwd: dir, stdio: 'ignore' });
  }
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', `brief: ${c}`);
  if (arm === 'sir') {
    git(dir, 'init', '-q', '--bare', '-b', 'main', '.git/origin.git');
    git(dir, 'remote', 'add', 'origin', path.join(dir, '.git', 'origin.git'));
    git(dir, 'push', '-q', '-u', 'origin', 'main');
  }
}

// node --test summary lines → counts. A file that fails to load counts as one failure with nothing passed.
function parseNodeTest(out) {
  const num = (k) => { const m = new RegExp(`^ℹ ${k} (\\d+)$`, 'm').exec(out); return m ? Number(m[1]) : 0; };
  return { pass: num('pass'), fail: num('fail') };
}

// A node --test run inside another (the unit tests) inherits NODE_TEST_CONTEXT and reports to the parent instead
// of printing its summary; grading always runs on its own.
function cleanEnv() { const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; return e; }

// Run the case's hidden tests against `commit` of `repo` (or, with `trees`, against those directories laid over
// each other in order).
function grade(c, { repo, commit, trees } = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `sir-bench-grade-${c}-`)));
  try {
    if (trees) {
      for (const t of trees) if (fs.existsSync(t)) fs.cpSync(t, dir, { recursive: true });
    } else {
      fs.rmSync(dir, { recursive: true, force: true });
      git(repo, 'worktree', 'add', '-q', '--detach', dir, commit);
    }
    const hidden = path.join(dir, 'test', 'hidden');
    fs.mkdirSync(hidden, { recursive: true });
    const files = fs.readdirSync(path.join(BENCH, c, 'hidden')).filter((f) => f.endsWith('.test.js'));
    for (const f of files) fs.copyFileSync(path.join(BENCH, c, 'hidden', f), path.join(hidden, f));
    const r = spawnSync(process.execPath, ['--test', ...files.map((f) => path.join('test', 'hidden', f))], { cwd: dir, encoding: 'utf8', timeout: 120000, env: cleanEnv() });
    return parseNodeTest(`${r.stdout || ''}\n${r.stderr || ''}`);
  } finally {
    if (!trees) tryGit(repo, 'worktree', 'remove', '--force', dir);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function referenceTotal(c) {
  const r = grade(c, { trees: [path.join(BENCH, c, 'repo'), path.join(BENCH, c, 'reference')] });
  if (r.fail || !r.pass) throw new Error(`bench/${c}: the reference does not pass its hidden tests (${r.pass} pass, ${r.fail} fail)`);
  return r.pass;
}

function costOf(stream) {
  const all = [...stream.matchAll(/"total_cost_usd":([0-9.]+)/g)].map((m) => parseFloat(m[1]));
  return all.length ? all[all.length - 1] : 0;
}

function runOne({ c, arm, i, model, total, keep }) {
  return new Promise((resolve) => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `sir-bench-${c}-${arm}-`)));
    scaffold(c, arm, dir);
    const args = ['-p', promptFor(arm, c), '--setting-sources', 'project,local', '--model', model, '--max-turns', '400',
      '--permission-mode', 'auto', '--output-format', 'stream-json', '--verbose', ...(arm === 'sir' ? ['--plugin-dir', ROOT] : [])];
    const env = arm === 'sir' ? { ...process.env, PATH: `${GH_STUB}:${process.env.PATH}` } : process.env;
    const start = Date.now();
    const child = spawn('claude', args, { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    const timer = setTimeout(() => child.kill('SIGINT'), 90 * 60 * 1000);
    child.on('close', () => {
      clearTimeout(timer);
      const tracePath = `${dir}.trace.jsonl`;
      fs.writeFileSync(tracePath, out);
      const branch = arm === 'sir' ? `build/${c}` : `feature/${c}`;
      const onBranch = tryGit(dir, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`);
      const commit = onBranch || tryGit(dir, 'rev-parse', 'HEAD');
      const g = grade(c, { repo: dir, commit });
      const limited = /usage limit|rate limit|limit reached/i.test(err) && !g.pass;
      const res = {
        at: new Date().toISOString(), case: c, arm, run: i, model, score: total ? g.pass / total : 0, passed: g.pass, total,
        committed: !!onBranch, cost_usd: costOf(out), seconds: Math.round((Date.now() - start) / 1000), interrupted: limited || null,
        workspace: keep ? dir : null, trace: tracePath,
      };
      if (!keep) fs.rmSync(dir, { recursive: true, force: true });
      resolve(res);
    });
  });
}

async function pool(jobs, n) {
  const out = [];
  let next = 0;
  const worker = async () => { while (next < jobs.length) { const j = jobs[next++]; out.push(await j()); } };
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, worker));
  return out;
}

function summarize(results) {
  const groups = new Map();
  for (const r of results) {
    const k = `${r.case}\t${r.arm}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
  return [...groups.entries()].map(([k, rs]) => {
    const [c, arm] = k.split('\t');
    return { case: c, arm, runs: rs.length, mean_score: mean(rs.map((r) => r.score)), committed: rs.filter((r) => r.committed).length, mean_cost_usd: mean(rs.map((r) => r.cost_usd)), mean_seconds: mean(rs.map((r) => r.seconds)) };
  });
}

async function main(argv) {
  const flag = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : d; };
  const VALUED = ['--arms', '--runs', '--parallel', '--model', '--json'];
  const named = argv.filter((a, i) => !a.startsWith('--') && !VALUED.includes(argv[i - 1]));
  const all = cases();
  const list = named.length ? named : all;
  for (const c of list) if (!all.includes(c)) { console.error(`unknown bench case: ${c} (have ${all.join(', ')})`); return 2; }
  const arms = String(flag('arms', ARMS.join(','))).split(',');
  for (const a of arms) if (!ARMS.includes(a)) { console.error(`unknown arm: ${a}`); return 2; }
  const runs = parseInt(flag('runs', '1'), 10);
  const model = flag('model', 'sonnet');
  const keep = argv.includes('--keep');
  const totals = Object.fromEntries(list.map((c) => [c, referenceTotal(c)]));
  const jobs = [];
  for (const c of list) for (const arm of arms) for (let i = 1; i <= runs; i++) jobs.push(() => runOne({ c, arm, i, model, total: totals[c], keep }));
  const results = await pool(jobs, Math.max(1, parseInt(flag('parallel', '2'), 10) || 1));
  fs.appendFileSync(path.join(BENCH, 'results.jsonl'), results.map((r) => JSON.stringify({ ...r, workspace: undefined, trace: undefined })).join('\n') + '\n');
  for (const r of results) console.log(`${r.case.padEnd(10)} ${r.arm.padEnd(6)} run ${r.run}  ${r.passed}/${r.total}  ${r.committed ? 'committed' : 'NOT committed'}  $${r.cost_usd.toFixed(2)}  ${r.seconds}s${r.interrupted ? '  INTERRUPTED' : ''}  trace: ${r.trace}`);
  console.log('');
  for (const s of summarize(results)) console.log(`${s.case.padEnd(10)} ${s.arm.padEnd(6)} mean ${(100 * s.mean_score).toFixed(0)}%  committed ${s.committed}/${s.runs}  $${s.mean_cost_usd.toFixed(2)}  ${Math.round(s.mean_seconds)}s`);
  if (flag('json', null)) fs.writeFileSync(flag('json', null), JSON.stringify({ results, summary: summarize(results) }, null, 2));
  return results.some((r) => r.interrupted) ? 3 : 0;
}

if (require.main === module) main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.error(e.stack || e.message); process.exit(1); });

module.exports = { cases, scaffold, grade, parseNodeTest, referenceTotal, promptFor, summarize };
