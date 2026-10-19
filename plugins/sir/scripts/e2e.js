#!/usr/bin/env node
'use strict';
// End-to-end runner for evals/<case>/ outside the `claude plugin eval` sandbox.
//
// Why: the eval sandbox cannot run git on macOS (the xcrun shim cannot write its cache), and
// sir is git-native. This runner reuses each case's scaffold.sh, prompt.md and graders/*.md,
// drives a real headless session (`claude -p --plugin-dir <sir>`) in a throwaway repo, and
// scores the same graders. Use `claude plugin eval` on Linux CI; use this locally.
//
//   node scripts/e2e.js <case> [<case>...] [--model sonnet] [--keep] [--parallel N] [--auto-continue]
//
// --continue <workspace>: a case stopped by the account's usage limit is reported as interrupted
// (not failed) with its workspace and position saved; this resumes it there after the reset.
// --auto-continue: instead of stopping there, wait for the reset the limit message names (a few minutes
// past it; every 30 minutes if it names none) and continue, up to --max-waits times (default 12).
// --parallel N runs up to N cases at once (each in its own child runner and workspace).
// Long cases stay within their time budget by resuming instead of one long session: frontmatter
// `step_timeout_seconds` caps each headless session, and `resume: {prompt, until: {path, pattern},
// max, compact, max_turns}` re-runs the resume prompt (after a /compact) until the file matches.
// `interrupts: [{path, pattern, delay_seconds}, ...]` fire in order, each once: the next one is armed on
// whichever session is running (scripted step or resume) and interrupts it once the workspace file
// matches, so a forced interruption lands e.g. mid-gate however the earlier sessions went.
//
// Grader support: regex (target last_message | results | trace | {source: file, path}), file_exists (path glob, min, exists),
// tool_used (tool, input_match, min, max), llm (judged by a separate `claude -p` call; `reference`: a target shown as ground truth),
// sessions (interrupted_min: forced interruptions that fired; early_stops_max: sessions that ended on their own while the case's `idle` file
// file exists and its condition was not met — a loop that stopped mid-run; resuming must not hide it;
// a planning session before the loop state exists is not one),
// context (max_peak_tokens, marker + max_growth_per_mark: the main session's context size per turn,
// read from the trace, and its growth between marker tool calls, e.g. one per chapter).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const fm = require('../lib/frontmatter');
const glob = require('../lib/glob');
const { results: resultsOf, usageLimited, armedInterrupt, judgeContent, earlyStop, resetAt, withModels, withEfforts } = require('./e2e-steps');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const model = flag('model', 'sonnet');
// LLM graders: sonnet by default (haiku flaked on borderline prose judgments); --judge-model to change.
const JUDGE = flag('judge-model', 'sonnet');
const keep = args.includes('--keep');
const runs = parseInt(flag('runs', '1'), 10);
const jsonOut = flag('json', null);
// What a run is made with, for comparing settings: --effort (the session's effort level), --models
// (implement=opus,check=opus: the case repo's models block), --label (a name for the combination);
// --log <file> appends one JSON line per run with all of it, its cost, time and grades.
const effort = flag('effort', null);
const modelsSpec = flag('models', null);
// --efforts implement=max,check=max: the case repo's effort block (agents' effort; --effort is the session's).
const effortsSpec = flag('efforts', null);
const label = flag('label', null);
const logOut = flag('log', null);
try { withModels('', modelsSpec); withEfforts('', effortsSpec); } catch (e) { console.error(e.message); process.exit(2); }
// Another plugin of this marketplace can run its cases with this runner: --cases-root <plugin dir>
// (where evals/ lives) and --with-plugin <dir> (repeatable; loaded next to the core).
const CASES_ROOT = path.resolve(flag('cases-root', ROOT));
const WITH = args.flatMap((a, i) => (a === '--with-plugin' ? [path.resolve(args[i + 1])] : []));
// --regrade <workspace>: re-run only the graders of the named case against a kept workspace and its
// trace (after a grader change), with no new session.
const REGRADE = flag('regrade', null) && fs.realpathSync(flag('regrade', null));
const CONTINUE = flag('continue', null) && fs.realpathSync(flag('continue', null));
const statePath = (cwd) => path.join(cwd, '..', `${path.basename(cwd)}.state.json`);
const VALUED = ['--continue', '--judge-model', '--model', '--runs', '--json', '--cases-root', '--with-plugin', '--regrade', '--parallel', '--max-waits', '--effort', '--efforts', '--models', '--label', '--log'];
const cases = args.filter((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1]));
const parallel = Math.max(1, parseInt(flag('parallel', '1'), 10) || 1);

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

function judge(criteria, content, reference) {
  const ref = reference ? `Reference — the tool output the agent worked from (ground truth; check the content against it):\n\n<reference>\n${reference.slice(-30000)}\n</reference>\n\n` : '';
  const prompt = `You are grading an AI agent's work. Criteria:\n\n${criteria}\n\n${ref}Content to grade:\n\n<content>\n${content}\n</content>\n\nCheck each criterion against the content in a few short sentences, then end with exactly one final line: VERDICT: PASS or VERDICT: FAIL.`;
  const votes = [];
  // A judge answer that is neither PASS nor FAIL (a refusal, an API error) is not a vote: retry it
  // once on another model, then report a judge error instead of counting it as FAIL.
  // The verdict comes last, after the reasoning (a verdict-first judge flips its own first word).
  // The prompt goes on stdin (a whole book is past Linux's per-argument limit); a book takes minutes to judge.
  const ask = (m) => { const r = spawnSync('claude', ['-p', '--model', m, '--max-turns', '1', '--tools', ''], { encoding: 'utf8', timeout: 900000, input: prompt }); const v = [...(r.stdout || '').matchAll(/VERDICT:\s*\**\s*(PASS|FAIL)\b/gi)].pop(); return v ? v[1].toUpperCase() : null; };
  for (let i = 0; i < 3; i++) {
    const v = ask(JUDGE) || ask(JUDGE === 'opus' ? 'sonnet' : 'opus');
    if (!v) return { passed: false, judge_error: true, explanation: `judge error: no PASS/FAIL verdict (refusal or API error) after retry; votes so far: ${votes.join(' ') || 'none'}` };
    votes.push(v);
    if (votes.filter((v) => v === 'PASS').length >= 2 || votes.filter((v) => v === 'FAIL').length >= 2) break;
  }
  return { passed: votes.filter((v) => v === 'PASS').length >= 2, explanation: `judge votes: ${votes.join(' ')}` };
}

// The main session's context per turn (input + cache tokens of its own assistant messages, not
// subagents'), its peak, and how much it grows between marker tool calls (a drop = compaction).
function contextStats(trace, marker) {
  const re = marker ? new RegExp(marker) : null;
  let cur = 0;
  let peak = 0;
  let lastMark = null;
  const growth = [];
  let marks = 0;
  for (const e of trace.events) {
    if (e.type !== 'assistant' || !e.message || e.parent_tool_use_id) continue;
    const u = e.message.usage;
    if (u) {
      const now = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
      if (now < cur * 0.6) lastMark = null; // compacted: growth restarts
      cur = now;
      peak = Math.max(peak, cur);
    }
    if (!re) continue;
    for (const c of e.message.content || []) {
      if (c.type !== 'tool_use' || !re.test(JSON.stringify(c.input))) continue;
      marks++;
      if (lastMark != null) growth.push(cur - lastMark);
      lastMark = cur;
    }
  }
  return { peak, marks, growth, max_growth: growth.length ? Math.max(...growth) : 0 };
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
      if (String(match).startsWith('atleast:')) return { passed: n >= want, explanation: `found ${n}, want ≥ ${want}` };
      return { passed: n === want, explanation: `found ${n}, want ${want}` };
    }
    if (d.type === 'sessions') {
      if (!ctx.sessions) return { passed: false, explanation: 'no session record (regrade)' };
      const early = ctx.sessions.filter((x) => x.early_stop);
      const max = d.early_stops_max == null ? 0 : d.early_stops_max;
      // interrupted_min: the case's forced interruptions (`interrupt:`) must actually have fired —
      // a session that ran past its interruption point would otherwise pass by coincidence.
      const fired = ctx.sessions.filter((x) => x.end === 'interrupted').length;
      const okInt = d.interrupted_min == null || fired >= d.interrupted_min;
      return { passed: early.length <= max && okInt, explanation: `${ctx.sessions.length} session(s): ${ctx.sessions.map((x) => x.end + (x.early_stop ? '(EARLY STOP)' : '')).join(', ')}${d.interrupted_min != null ? `; ${fired} forced interruption(s), want ≥ ${d.interrupted_min}` : ''}` };
    }
    if (d.type === 'context') {
      const c = contextStats(ctx.trace, d.marker);
      const fails = [];
      if (d.max_peak_tokens && c.peak > d.max_peak_tokens) fails.push(`peak ${c.peak} > ${d.max_peak_tokens}`);
      if (d.max_growth_per_mark && c.max_growth > d.max_growth_per_mark) fails.push(`growth ${c.max_growth} between marks > ${d.max_growth_per_mark}`);
      if (d.marker && d.min_marks && c.marks < d.min_marks) fails.push(`only ${c.marks} marker(s)`);
      return { passed: !fails.length, explanation: `peak ${c.peak} tokens, ${c.marks} mark(s), growth per mark: ${c.growth.join(', ') || '—'}${fails.length ? ` — ${fails.join('; ')}` : ''}` };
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
    // `reference` (a target, e.g. the CLI's output file) is shown to the judge as ground truth, so it
    // checks the reply's figures against it instead of guessing whether they were invented.
    if (d.type === 'llm') {
      const shown = judgeContent(targetText(d.focus || d.target, ctx), d.focus || d.target);
      if (shown.error) return { passed: false, judge_error: true, explanation: shown.error };
      return judge(g.body.trim(), shown.text, d.reference ? targetText(d.reference, ctx) : null);
    }
    return { passed: false, explanation: `unsupported grader type ${d.type}` };
  } catch (e) {
    return { passed: false, explanation: `grader threw: ${e.message}` };
  }
}

function runCase(name) {
  const dir = [path.join(CASES_ROOT, 'evals', name), path.join(CASES_ROOT, 'evals-live', name)].find((d) => fs.existsSync(d)) || path.join(CASES_ROOT, 'evals', name);
  const prompt = fm.split(fs.readFileSync(path.join(dir, 'prompt.md'), 'utf8'));
  const saved = CONTINUE && fs.existsSync(statePath(CONTINUE)) ? JSON.parse(fs.readFileSync(statePath(CONTINUE), 'utf8')) : null;
  if (CONTINUE && !saved) return { name, score: 0, error: `no saved state for ${CONTINUE} (only usage-limit interruptions can be continued)` };
  const cwd = REGRADE || CONTINUE || fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `sir-e2e-${name}-`)));
  if (!REGRADE && !CONTINUE && fs.existsSync(path.join(dir, 'scaffold.sh'))) {
    const s = spawnSync('bash', [path.join(dir, 'scaffold.sh')], { cwd, encoding: 'utf8' });
    if (s.status !== 0) return { name, score: 0, error: `scaffold failed: ${s.stderr}` };
    const cfg = path.join(cwd, '.sir', 'config.yaml');
    if ((modelsSpec || effortsSpec) && fs.existsSync(cfg)) {
      fs.writeFileSync(cfg, withEfforts(withModels(fs.readFileSync(cfg, 'utf8'), modelsSpec), effortsSpec));
      spawnSync('git', ['-c', 'user.name=eval', '-c', 'user.email=eval@example.com', 'commit', '-qam', `models: ${modelsSpec || '-'}; effort: ${effortsSpec || '-'}`], { cwd });
    }
  }
  const tracePath = path.join(cwd, '..', `${path.basename(cwd)}.trace.jsonl`);
  // EnterWorktree/ExitWorktree are unavailable in the eval sandbox but are what real sessions use.
  const tools = [...(prompt.data.allowed_tools || []), 'EnterWorktree', 'ExitWorktree'].join(',');
  const start = Date.now();
  // A case may ship stub binaries (e.g. a gh stub) in evals/<case>/bin; they shadow real ones.
  const stubBin = path.join(dir, 'bin');
  const runEnv = fs.existsSync(stubBin) ? { ...process.env, PATH: `${stubBin}:${process.env.PATH}` } : process.env;
  // A case may continue the same session with more prompts (`then:` in the frontmatter, each a
  // string or {prompt, max_turns}) — e.g. a run interrupted mid-gate, then "/compact", then a resume.
  const steps = REGRADE ? [] : [{ prompt: prompt.body.trim(), max_turns: prompt.data.max_turns || 30 }, ...(prompt.data.then || []).map((x) => (typeof x === 'string' ? { prompt: x, max_turns: 5 } : x))];
  // A continued run gets the time budget it had left when it was interrupted.
  const deadline = Date.now() + (saved ? saved.time_left_ms : (prompt.data.timeout_seconds || 600) * 1000);
  const stepCap = (prompt.data.step_timeout_seconds || 0) * 1000;
  let stdout = saved ? fs.readFileSync(path.join(cwd, '..', `${path.basename(cwd)}.trace.jsonl`), 'utf8') : '';
  let session = saved ? saved.session : null;
  let cost = saved ? saved.cost : 0;
  let resumes = saved ? saved.resumes : 0;
  let fired = saved ? saved.fired || 0 : 0;
  const sessions = saved ? saved.sessions : [];
  let interrupted = null;
  const resume = REGRADE ? null : prompt.data.resume || null;
  const done = () => {
    if (!resume || !resume.until) return true;
    const p = path.join(cwd, resume.until.path);
    return fs.existsSync(p) && new RegExp(resume.until.pattern).test(fs.readFileSync(p, 'utf8'));
  };
  // Scripted steps first; then, while the case's `until` is not met, compact and resume (bounded).
  const queue = saved ? saved.queue : [...steps];
  while (queue.length || (resume && session && !done() && resumes < (resume.max || 3))) {
    if (!queue.length) {
      resumes++;
      if (resume.compact !== false) queue.push({ prompt: '/compact', max_turns: 5 });
      queue.push({ prompt: resume.prompt, max_turns: resume.max_turns || 300 });
    }
    const st = queue.shift();
    const left = deadline - Date.now();
    if (left <= 0) break;
    const claudeArgs = [
      '-p', st.prompt, ...(session ? ['--resume', session] : []), '--plugin-dir', ROOT, ...WITH.flatMap((p) => ['--plugin-dir', p]), '--model', model, ...(effort ? ['--effort', effort] : []),
      '--max-turns', String(st.max_turns || 30), '--allowedTools', tools,
      '--permission-mode', 'dontAsk', '--output-format', 'stream-json', '--verbose',
    ];
    // The armed interrupt stops this session (as a Ctrl-C) once its workspace file matches.
    const int = armedInterrupt(prompt.data.interrupts, fired, st.prompt);
    const [bin, binArgs] = int ? [process.execPath, [path.join(__dirname, 'e2e-interrupt.js'), JSON.stringify(int), '--', 'claude', ...claudeArgs]] : ['claude', claudeArgs];
    const r = spawnSync(bin, binArgs, { cwd, env: runEnv, encoding: 'utf8', timeout: stepCap ? Math.min(left, stepCap) : left, killSignal: 'SIGINT', maxBuffer: 512 * 1024 * 1024, input: '' });
    stdout += r.stdout || '';
    // Usage limit: put this step back, save the position, and stop without grading.
    if (usageLimited(r.stdout, r.stderr)) {
      const m0 = [...(r.stdout || '').matchAll(/"session_id":"([0-9a-f-]{36})"/g)];
      if (m0.length) session = m0[m0.length - 1][1];
      queue.unshift(st);
      const hit = resultsOf(r.stdout).map((x) => String(x.result || '')).find((x) => /limit/i.test(x));
      interrupted = String(hit || r.stderr || 'usage limit').split('\n')[0].slice(0, 200);
      break;
    }
    const res = resultsOf(r.stdout).map((x) => x.subtype).pop();
    if (int && /e2e-interrupt: matched/.test(r.stderr || '')) fired++;
    const end = int && /e2e-interrupt: matched/.test(r.stderr || '') ? 'interrupted' : r.error && r.error.code === 'ETIMEDOUT' ? 'timeout' : res || (r.signal ? `signal:${r.signal}` : 'no-result');
    const readWs = (rel) => { const p = path.join(cwd, rel); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
    const idle = prompt.data.idle ? (() => { const t = readWs(prompt.data.idle.path); return t == null ? null : new RegExp(prompt.data.idle.pattern).test(t); })() : null;
    sessions.push({ prompt: st.prompt.split('\n')[0].slice(0, 60), end, idle, early_stop: earlyStop({ end, prompt: st.prompt, idle: prompt.data.idle, read: readWs, done: done() }) });
    // total_cost_usd is cumulative within one invocation: take the step's last result, sum over steps.
    const costs = [...(r.stdout || '').matchAll(/"total_cost_usd":([0-9.]+)/g)].map((x) => parseFloat(x[1]));
    if (costs.length) cost += costs[costs.length - 1];
    const m = [...(r.stdout || '').matchAll(/"session_id":"([0-9a-f-]{36})"/g)];
    if (m.length) session = m[m.length - 1][1];
    if (!session) break;
  }
  if (!REGRADE) fs.writeFileSync(tracePath, stdout);
  if (interrupted) {
    fs.writeFileSync(statePath(cwd), JSON.stringify({ name, session, cost, resumes, fired, sessions, queue, time_left_ms: Math.max(0, deadline - Date.now()), interrupted, at: new Date().toISOString() }, null, 2) + '\n');
    return { name, score: null, interrupted, cost_usd: cost, seconds: Math.round((Date.now() - start) / 1000), turns: 0, results: [], cwd, trace: tracePath, last_message: interrupted };
  }
  if (saved) fs.rmSync(statePath(cwd), { force: true });
  else cost = [...fs.readFileSync(tracePath, 'utf8').matchAll(/"total_cost_usd":([0-9.]+)/g)].map((x) => parseFloat(x[1])).pop() || 0;
  const trace = parseTrace(tracePath);
  const results_ = trace.events.filter((e) => e.type === 'result');
  const result = { total_cost_usd: cost, num_turns: results_.reduce((a, e) => a + (e.num_turns || 0), 0) };
  const graders = fs.readdirSync(path.join(dir, 'graders')).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const g = fm.split(fs.readFileSync(path.join(dir, 'graders', f), 'utf8'));
    return { name: f.replace(/\.md$/, ''), data: g.data, body: g.body, weight: g.data.weight || 1 };
  });
  const ctx = { cwd, trace, sessions };
  const results = graders.map((g) => ({ name: g.name, weight: g.weight, ...grade(g, ctx) }));
  const total = results.reduce((s, x) => s + x.weight, 0);
  const score = results.reduce((s, x) => s + (x.passed ? x.weight : 0), 0) / total;
  const out = { name, score, resumes, sessions, context: contextStats(trace), cost_usd: result.total_cost_usd, seconds: Math.round((Date.now() - start) / 1000), turns: result.num_turns, results, cwd, trace: tracePath, last_message: trace.last.slice(0, 1500) };
  if (!keep && !REGRADE && score === 1) fs.rmSync(cwd, { recursive: true, force: true });
  return out;
}

const summary = [];
// No case names = every case under <cases-root>/evals (live cases in evals-live/ only when named).
if (!cases.length) {
  const d = path.join(CASES_ROOT, 'evals');
  if (fs.existsSync(d)) cases.push(...fs.readdirSync(d).filter((c) => fs.existsSync(path.join(d, c, 'prompt.md'))).sort());
}
function print(res) {
  if (res.interrupted) { console.log(`\n⏸ ${res.name}  interrupted by the usage limit ($${(res.cost_usd || 0).toFixed(2)} so far): ${res.interrupted}\n  continue after the reset: node scripts/e2e.js ${res.name} --continue ${res.cwd} [same --cases-root/--with-plugin]`); return; }
  console.log(`\n${res.score === 1 ? '✓' : '✗'} ${res.name}  score ${res.score != null ? res.score.toFixed(2) : '0'}  $${(res.cost_usd || 0).toFixed(2)}  ${res.seconds || 0}s  turns ${res.turns}${res.resumes ? `  resumes ${res.resumes}` : ''}${res.context && res.context.peak ? `  ctx peak ${Math.round(res.context.peak / 1000)}k` : ''}`);
  if (res.error) console.log(`  error: ${res.error}`);
  for (const g of res.results || []) console.log(`  ${g.passed ? '✓' : '✗'} ${g.name}: ${g.explanation}`);
  if (res.score !== 1) console.log(`  workspace: ${res.cwd}\n  trace: ${res.trace}\n  last message: ${(res.last_message || '').replace(/\n/g, '\n    ')}`);
}

// --parallel N: each (case, run) in its own child runner; results are printed as each finishes.
async function runParallel(jobs) {
  const { spawn } = require('child_process');
  const own = ['--parallel', '--json', '--runs', '--log'];
  const pass = args.filter((a, i) => !cases.includes(a) && !own.includes(a) && !own.includes(args[i - 1]));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sir-e2e-par-'));
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      const out = path.join(tmp, `${j.name}-${j.run}.json`);
      await new Promise((resolve) => {
        const ch = spawn(process.execPath, [__filename, j.name, ...pass, '--json', out], { stdio: ['ignore', 'ignore', 'inherit'] });
        ch.on('close', resolve);
      });
      let rows = [];
      try { rows = JSON.parse(fs.readFileSync(out, 'utf8')); } catch { rows = [{ name: j.name, score: 0, error: 'runner crashed' }]; }
      for (const r of rows) { const res = { ...r, run: j.run, results: (r.graders || []).map((g) => ({ ...g, explanation: g.explanation || '' })) }; summary.push(res); print(res); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, worker));
}

// --auto-continue: each case stopped by the usage limit waits for the reset, then continues in a
// child runner (--continue <its workspace>); the child's result replaces the interrupted one.
async function autoContinue() {
  const { spawn } = require('child_process');
  const drop = ['--parallel', '--json', '--runs', '--continue', '--auto-continue', '--max-waits', '--log'];
  const pass = args.filter((a, i) => !cases.includes(a) && !drop.includes(a) && !drop.includes(args[i - 1]));
  const maxWaits = parseInt(flag('max-waits', '12'), 10);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sir-e2e-wait-'));
  await Promise.all(summary.map(async (res, i) => {
    for (let n = 1; summary[i].interrupted && n <= maxWaits; n++) {
      const at = resetAt(summary[i].interrupted);
      // SIR_E2E_WAIT_MS overrides the wait (to test this loop with a stub claude).
      const ms = process.env.SIR_E2E_WAIT_MS ? +process.env.SIR_E2E_WAIT_MS : at ? Math.max(60e3, at.getTime() - Date.now() + 3 * 60e3) : 30 * 60e3;
      console.log(`\n⏳ ${res.name}: waiting ${Math.round(ms / 60e3)} min for the usage limit${at ? ` (resets ${at.toISOString()})` : ''}, then continuing (wait ${n}/${maxWaits})`);
      await new Promise((r) => setTimeout(r, ms));
      const out = path.join(tmp, `${res.name}-${res.run}-${n}.json`);
      await new Promise((resolve) => spawn(process.execPath, [__filename, res.name, '--continue', summary[i].cwd, ...pass, '--json', out], { stdio: ['ignore', 'inherit', 'inherit'] }).on('close', resolve));
      let rows = [];
      try { rows = JSON.parse(fs.readFileSync(out, 'utf8')); } catch { rows = [{ name: res.name, score: 0, error: 'runner crashed while continuing', cwd: summary[i].cwd }]; }
      const r = rows[0];
      // The child printed its own result.
      summary[i] = { ...r, run: res.run, results: (r.graders || []).map((g) => ({ ...g, explanation: g.explanation || '' })) };
    }
  }));
}

async function main() {
  const jobs = cases.flatMap((c) => Array.from({ length: runs }, (_, i) => ({ name: c, run: i + 1 })));
  if (parallel > 1 && jobs.length > 1 && !REGRADE) await runParallel(jobs);
  else for (const j of jobs) { const res = runCase(j.name); res.run = j.run; summary.push(res); print(res); }
  if (args.includes('--auto-continue') && !REGRADE) await autoContinue();
  finish();
}

function finish() {
const made = { label, model, effort, models: modelsSpec, efforts: effortsSpec };
if (logOut) for (const s of summary) fs.appendFileSync(logOut, JSON.stringify({ at: new Date().toISOString(), ...made, case: s.name, run: s.run, score: s.score, cost_usd: s.cost_usd || 0, seconds: s.seconds || 0, turns: s.turns, sessions: (s.sessions || []).length, resumes: s.resumes || 0, ctx_peak: s.context ? s.context.peak : null, interrupted: s.interrupted || null, error: s.error || null, cwd: s.cwd, graders: (s.results || []).map((g) => ({ name: g.name, passed: g.passed })) }) + '\n');
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(summary.map((s) => ({ name: s.name, run: s.run, score: s.score, cost_usd: s.cost_usd || 0, seconds: s.seconds || 0, error: s.error || null, interrupted: s.interrupted || null, resumes: s.resumes || 0, sessions: s.sessions || [], context: s.context || null, turns: s.turns, cwd: s.cwd, trace: s.trace, last_message: s.last_message, graders: (s.results || []).map((g) => ({ name: g.name, passed: g.passed, explanation: g.explanation })) })), null, 2));
// Exit 3 = something was interrupted by the usage limit (not a failure; continue it later).
process.exit(summary.some((s) => s.interrupted) ? 3 : summary.every((s) => s.score === 1) ? 0 : 1);
}

main();
