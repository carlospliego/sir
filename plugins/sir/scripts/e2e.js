#!/usr/bin/env node
'use strict';
// End-to-end runner for evals/<case>/ outside the `claude plugin eval` sandbox.
//
// Why: the eval sandbox cannot run git on macOS (the xcrun shim cannot write its cache), and
// sir is git-native. This runner reuses each case's scaffold.sh, prompt.md and graders/*.md,
// drives a real headless session (`claude -p --plugin-dir <sir>`) in a throwaway repo, and
// scores the same graders. Use `claude plugin eval` on Linux CI; use this locally.
//
//   node scripts/e2e.js <case> [<case>...] [--model sonnet] [--keep]
//
// Grader support: regex (target last_message | results | trace | {source: file, path}), file_exists (path glob, min, exists),
// tool_used (tool, input_match, min, max), llm (judged by a separate `claude -p` call).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const fm = require('../lib/frontmatter');
const glob = require('../lib/glob');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const model = flag('model', 'sonnet');
const keep = args.includes('--keep');
const runs = parseInt(flag('runs', '1'), 10);
const jsonOut = flag('json', null);
// Another plugin of this marketplace can run its cases with this runner: --cases-root <plugin dir>
// (where evals/ lives) and --with-plugin <dir> (repeatable; loaded next to the core).
const CASES_ROOT = path.resolve(flag('cases-root', ROOT));
const WITH = args.flatMap((a, i) => (a === '--with-plugin' ? [path.resolve(args[i + 1])] : []));
// --regrade <workspace>: re-run only the graders of the named case against a kept workspace and its
// trace (after a grader change), with no new session.
const REGRADE = flag('regrade', null) && fs.realpathSync(flag('regrade', null));
const cases = args.filter((a, i) => !a.startsWith('--') && !['--model', '--runs', '--json', '--cases-root', '--with-plugin', '--regrade'].includes(args[i - 1]));

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '.git' ? [] : walk(p);
    return [p];
  });
}

function parseTrace(file) {
  const events = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const toolUses = [];
  let last = '';
  const results = [];
  for (const e of events) {
    if (e.type === 'assistant' && e.message) {
      for (const c of e.message.content || []) {
        if (c.type === 'tool_use') toolUses.push({ name: c.name, input: c.input });
        if (c.type === 'text' && c.text.trim()) last = c.text;
      }
    }
    if (e.type === 'result' && typeof e.result === 'string' && e.result.trim()) { last = e.result; results.push(e.result); }
  }
  return { events, toolUses, last, results, raw: fs.readFileSync(file, 'utf8') };
}

function targetText(target, ctx) {
  if (!target || target === 'last_message') return ctx.trace.last;
  // Every turn-end message: a late background wake-up can follow the message being graded.
  if (target === 'results') return ctx.trace.results.map((r, i) => `--- turn end ${i + 1} ---\n${r}`).join('\n\n');
  if (target === 'trace') return ctx.trace.raw;
  if (target.source === 'file') {
    // A glob path (e.g. a dated report) grades the last matching file.
    const rel = target.path.includes('*') ? walk(ctx.cwd).map((x) => path.relative(ctx.cwd, x)).filter((x) => glob.match(target.path, x)).sort().pop() || target.path : target.path;
    const p = path.join(ctx.cwd, rel);
    if (!fs.existsSync(p)) throw new Error(`file ${target.path} does not exist`);
    return fs.readFileSync(p, 'utf8');
  }
  throw new Error(`unsupported target ${JSON.stringify(target)}`);
}

function judge(criteria, content) {
  const prompt = `You are grading an AI agent's work. Criteria:\n\n${criteria}\n\nContent to grade:\n\n<content>\n${content.slice(-60000)}\n</content>\n\nAnswer with exactly one word on the first line: PASS or FAIL. Then one sentence why.`;
  const votes = [];
  for (let i = 0; i < 3; i++) {
    const r = spawnSync('claude', ['-p', prompt, '--model', 'haiku', '--max-turns', '1', '--tools', ''], { encoding: 'utf8', timeout: 180000, input: '' });
    votes.push(/^\s*PASS/i.test(r.stdout || '') ? 'PASS' : 'FAIL');
    if (votes.filter((v) => v === 'PASS').length >= 2 || votes.filter((v) => v === 'FAIL').length >= 2) break;
  }
  return { passed: votes.filter((v) => v === 'PASS').length >= 2, explanation: `judge votes: ${votes.join(' ')}` };
}

function grade(g, ctx) {
  const d = g.data;
  try {
    if (d.type === 'regex') {
      const text = targetText(d.target, ctx);
      const re = new RegExp(d.pattern, (d.flags || '') + 'g');
      const n = (text.match(re) || []).length;
      const match = d.match || 'contains';
      if (match === 'contains') return { passed: n > 0, explanation: n ? 'matched' : 'pattern not found' };
      if (match === 'not_contains') return { passed: n === 0, explanation: n ? `found ${n}x` : 'absent as expected' };
      const want = parseInt(String(match).split(':')[1], 10);
      return { passed: n === want, explanation: `found ${n}, want ${want}` };
    }
    if (d.type === 'file_exists') {
      const files = walk(ctx.cwd).map((f) => path.relative(ctx.cwd, f));
      const hit = files.filter((f) => glob.match(d.path, f));
      const want = d.exists !== false;
      return { passed: want ? hit.length >= (d.min || 1) : hit.length === 0, explanation: hit.length ? `found ${hit.length}: ${hit.slice(0, 3).join(', ')}` : 'none found' };
    }
    if (d.type === 'tool_used') {
      const re = d.input_match ? new RegExp(d.input_match) : null;
      const n = ctx.trace.toolUses.filter((t) => t.name === d.tool && (!re || re.test(JSON.stringify(t.input)))).length;
      const min = d.min != null ? d.min : 1;
      const max = d.max != null ? d.max : Infinity;
      return { passed: n >= min && n <= max, explanation: `${d.tool} called ${n}x (expected ${min}..${max})` };
    }
    if (d.type === 'llm') return judge(g.body.trim(), targetText(d.focus || d.target, ctx));
    return { passed: false, explanation: `unsupported grader type ${d.type}` };
  } catch (e) {
    return { passed: false, explanation: `grader threw: ${e.message}` };
  }
}

function runCase(name) {
  const dir = [path.join(CASES_ROOT, 'evals', name), path.join(CASES_ROOT, 'evals-live', name)].find((d) => fs.existsSync(d)) || path.join(CASES_ROOT, 'evals', name);
  const prompt = fm.split(fs.readFileSync(path.join(dir, 'prompt.md'), 'utf8'));
  const cwd = REGRADE || fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `sir-e2e-${name}-`)));
  if (!REGRADE && fs.existsSync(path.join(dir, 'scaffold.sh'))) {
    const s = spawnSync('bash', [path.join(dir, 'scaffold.sh')], { cwd, encoding: 'utf8' });
    if (s.status !== 0) return { name, score: 0, error: `scaffold failed: ${s.stderr}` };
  }
  const tracePath = path.join(cwd, '..', `${path.basename(cwd)}.trace.jsonl`);
  // EnterWorktree/ExitWorktree are unavailable in the eval sandbox but are what real sessions use.
  const tools = [...(prompt.data.allowed_tools || []), 'EnterWorktree', 'ExitWorktree'].join(',');
  const start = Date.now();
  // A case may ship stub binaries (e.g. a gh stub) in evals/<case>/bin; they shadow real ones.
  const stubBin = path.join(dir, 'bin');
  const runEnv = fs.existsSync(stubBin) ? { ...process.env, PATH: `${stubBin}:${process.env.PATH}` } : process.env;
  // A case may continue the same session with more prompts (`then:` in the frontmatter, each a
  // string or {prompt, max_turns}) — e.g. a turn-limited run, then "/compact", then a resume.
  const steps = REGRADE ? [] : [{ prompt: prompt.body.trim(), max_turns: prompt.data.max_turns || 30 }, ...(prompt.data.then || []).map((x) => (typeof x === 'string' ? { prompt: x, max_turns: 5 } : x))];
  const deadline = Date.now() + (prompt.data.timeout_seconds || 600) * 1000;
  let stdout = '';
  let session = null;
  let cost = 0;
  for (const st of steps) {
    const left = deadline - Date.now();
    if (left <= 0) break;
    const r = spawnSync('claude', [
      '-p', st.prompt, ...(session ? ['--resume', session] : []), '--plugin-dir', ROOT, ...WITH.flatMap((p) => ['--plugin-dir', p]), '--model', model,
      '--max-turns', String(st.max_turns || 30), '--allowedTools', tools,
      '--permission-mode', 'dontAsk', '--output-format', 'stream-json', '--verbose',
    ], { cwd, env: runEnv, encoding: 'utf8', timeout: left, maxBuffer: 512 * 1024 * 1024, input: '' });
    stdout += r.stdout || '';
    // total_cost_usd is cumulative within one invocation: take the step's last result, sum over steps.
    const costs = [...(r.stdout || '').matchAll(/"total_cost_usd":([0-9.]+)/g)].map((x) => parseFloat(x[1]));
    if (costs.length) cost += costs[costs.length - 1];
    const m = [...(r.stdout || '').matchAll(/"session_id":"([0-9a-f-]{36})"/g)];
    if (m.length) session = m[m.length - 1][1];
    if (!session) break;
  }
  if (!REGRADE) fs.writeFileSync(tracePath, stdout);
  else cost = [...fs.readFileSync(tracePath, 'utf8').matchAll(/"total_cost_usd":([0-9.]+)/g)].map((x) => parseFloat(x[1])).pop() || 0;
  const trace = parseTrace(tracePath);
  const results_ = trace.events.filter((e) => e.type === 'result');
  const result = { total_cost_usd: cost, num_turns: results_.reduce((a, e) => a + (e.num_turns || 0), 0) };
  const graders = fs.readdirSync(path.join(dir, 'graders')).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const g = fm.split(fs.readFileSync(path.join(dir, 'graders', f), 'utf8'));
    return { name: f.replace(/\.md$/, ''), data: g.data, body: g.body, weight: g.data.weight || 1 };
  });
  const ctx = { cwd, trace };
  const results = graders.map((g) => ({ name: g.name, weight: g.weight, ...grade(g, ctx) }));
  const total = results.reduce((s, x) => s + x.weight, 0);
  const score = results.reduce((s, x) => s + (x.passed ? x.weight : 0), 0) / total;
  const out = { name, score, cost_usd: result.total_cost_usd, seconds: Math.round((Date.now() - start) / 1000), turns: result.num_turns, results, cwd, trace: tracePath, last_message: trace.last.slice(0, 1500) };
  if (!keep && !REGRADE && score === 1) fs.rmSync(cwd, { recursive: true, force: true });
  return out;
}

const summary = [];
// No case names = every case under <cases-root>/evals (live cases in evals-live/ only when named).
if (!cases.length) {
  const d = path.join(CASES_ROOT, 'evals');
  if (fs.existsSync(d)) cases.push(...fs.readdirSync(d).filter((c) => fs.existsSync(path.join(d, c, 'prompt.md'))).sort());
}
for (const c of cases) for (let n = 1; n <= runs; n++) {
  const res = runCase(c);
  res.run = n;
  summary.push(res);
  console.log(`\n${res.score === 1 ? '✓' : '✗'} ${res.name}  score ${res.score != null ? res.score.toFixed(2) : '0'}  $${(res.cost_usd || 0).toFixed(2)}  ${res.seconds || 0}s  turns ${res.turns}`);
  if (res.error) console.log(`  error: ${res.error}`);
  for (const g of res.results || []) console.log(`  ${g.passed ? '✓' : '✗'} ${g.name}: ${g.explanation}`);
  if (res.score !== 1) console.log(`  workspace: ${res.cwd}\n  trace: ${res.trace}\n  last message: ${(res.last_message || '').replace(/\n/g, '\n    ')}`);
}
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(summary.map((s) => ({ name: s.name, run: s.run, score: s.score, cost_usd: s.cost_usd || 0, seconds: s.seconds || 0, error: s.error || null, graders: (s.results || []).map((g) => ({ name: g.name, passed: g.passed })) })), null, 2));
process.exit(summary.every((s) => s.score === 1) ? 0 : 1);
