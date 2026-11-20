#!/usr/bin/env node
'use strict';
// End-to-end runner for evals/<case>/ outside the `claude plugin eval` sandbox.
//
// Why: the eval sandbox cannot run git on macOS (the xcrun shim cannot write its cache), and
// sir is git-native. This runner reuses each case's scaffold.sh, prompt.md and graders/*.md,
// drives a real headless session (`claude -p --plugin-dir <sir>`) in a throwaway repo, and
// scores the same graders. Use `claude plugin eval` on Linux CI; use this locally.
//
//   node scripts/e2e.js [<case>...] [--model sonnet] [--keep] [--parallel N] [--runs N] [--regrade <workspace>]
//
// No case names = every case under evals/ (live cases in evals-live/ only when named). --parallel N
// runs up to N cases at once (each in its own child runner and workspace). A case stopped by the
// account's usage limit is reported as interrupted (exit 3), not failed.
//
// Grader support: regex (target last_message | results | trace | {source: file, path}), file_exists (path glob, min, exists),
// tool_used (tool, input_match, min, max), llm (judged by a separate `claude -p` call on its `focus`, the same keys `claude plugin eval` accepts),
// no_denials (no tool call was refused; `allow` lists tool-name regexes that may be, `ignore_reasons` regexes on
// the refusal text, e.g. sir's own gate rejecting a command that cannot work, which the model fixes at once).
//
// Permissions: by default a case runs in dontAsk with its `allowed_tools` pre-approved (the eval sandbox's
// setup). A case that sets `permission_mode` (dontAsk | auto | acceptEdits) runs with only what sir's own skills
// grant plus exactly the `allowed_tools` it lists (nothing added), as a real hands-off session does: that is how a permission rule that
// never matches (or a write the auto-mode classifier refuses) shows up.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const fm = require('../lib/frontmatter');
const glob = require('../lib/glob');
const { results: resultsOf, usageLimited, judgeContent, withModels, withEfforts } = require('./e2e-steps');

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
// --regrade <workspace>: re-run only the graders of the named case against a kept workspace and its
// trace (after a grader change), with no new session.
const REGRADE = flag('regrade', null) && fs.realpathSync(flag('regrade', null));
const VALUED = ['--judge-model', '--model', '--runs', '--json', '--regrade', '--parallel', '--effort', '--efforts', '--models', '--label', '--log'];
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
  const denials = [];
  const resultText = {}; // tool_use_id → the tool result's text (why a denial happened)
  for (const e of events) {
    if (e.type === 'result' && Array.isArray(e.permission_denials)) denials.push(...e.permission_denials);
    if (e.type === 'user' && e.message && Array.isArray(e.message.content)) {
      for (const c of e.message.content) if (c.type === 'tool_result') resultText[c.tool_use_id] = typeof c.content === 'string' ? c.content : JSON.stringify(c.content);
    }
    if (e.type === 'assistant' && e.message) {
      for (const c of e.message.content || []) {
        if (c.type === 'tool_use') toolUses.push({ name: c.name, input: c.input });
        if (c.type === 'text' && c.text.trim()) last = c.text;
      }
    }
    if (e.type === 'result' && typeof e.result === 'string' && e.result.trim()) { last = e.result; results.push(e.result); }
  }
  for (const d of denials) d.reason = resultText[d.tool_use_id] || '';
  return { events, toolUses, last, results, denials, raw: fs.readFileSync(file, 'utf8') };
}

// A /sir:yolo conductor runs each build stage in its own headless session (sir yolo stage), whose events never reach
// the conductor's stream. Fold them in, so tool_used and no_denials graders judge every session of the run: each
// stage session's transcript (and its subagents') from ~/.claude/projects, and its denials from the stage log.
function addStageSessions(trace, cwd) {
  const logs = [];
  try { for (const d of fs.readdirSync(path.join(cwd, '.sir', 'runs', 'yolo'))) logs.push(path.join(cwd, '.sir', 'runs', 'yolo', d, 'stages.jsonl')); } catch { return trace; }
  const projects = path.join(os.homedir(), '.claude', 'projects');
  let dirs = [];
  try { dirs = fs.readdirSync(projects).map((d) => path.join(projects, d)); } catch { /* none */ }
  trace.stages = [];
  for (const log of logs) {
    if (!fs.existsSync(log)) continue;
    for (const line of fs.readFileSync(log, 'utf8').split('\n').filter(Boolean)) {
      let row;
      try { row = JSON.parse(line); } catch { continue; }
      if (!row.session) continue;
      const files = [];
      for (const d of dirs) {
        const main = path.join(d, `${row.session}.jsonl`);
        if (fs.existsSync(main)) files.push(main);
        const sub = path.join(d, row.session, 'subagents');
        try { for (const x of fs.readdirSync(sub)) if (x.endsWith('.jsonl')) files.push(path.join(sub, x)); } catch { /* none */ }
      }
      const resultText = {};
      let peak = 0;
      for (const file of files) {
        for (const l of fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
          let e;
          try { e = JSON.parse(l); } catch { continue; }
          const c = e.message && Array.isArray(e.message.content) ? e.message.content : [];
          if (e.type === 'user') for (const b of c) if (b.type === 'tool_result') resultText[b.tool_use_id] = typeof b.content === 'string' ? b.content : JSON.stringify(b.content);
          if (e.type === 'assistant') {
            for (const b of c) if (b.type === 'tool_use') trace.toolUses.push({ name: b.name, input: b.input, session: row.session });
            const u = e.message.usage;
            if (u && file.endsWith(`${row.session}.jsonl`)) peak = Math.max(peak, (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0));
          }
        }
      }
      for (const d of row.denied || []) trace.denials.push({ ...d, reason: resultText[d.tool_use_id] || '', session: row.session });
      trace.stages.push({ session: row.session, slug: row.slug, detail: row.detail, transcripts: files.length, peak, usd: row.usd || 0 });
    }
  }
  return trace;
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
  const prompt = `You are grading an AI agent's work. Criteria:\n\n${criteria}\n\nContent to grade:\n\n<content>\n${content}\n</content>\n\nCheck each criterion against the content in a few short sentences, then end with exactly one final line: VERDICT: PASS or VERDICT: FAIL.`;
  const votes = [];
  // A judge answer that is neither PASS nor FAIL (a refusal, an API error) is not a vote: retry it
  // once on another model, then report a judge error instead of counting it as FAIL.
  // The verdict comes last, after the reasoning (a verdict-first judge flips its own first word).
  // The prompt goes on stdin (a large file is past Linux's per-argument limit).
  const ask = (m) => { const r = spawnSync('claude', ['-p', '--setting-sources', 'project,local', '--model', m, '--max-turns', '1', '--tools', ''], { encoding: 'utf8', timeout: 900000, input: prompt }); const v = [...(r.stdout || '').matchAll(/VERDICT:\s*\**\s*(PASS|FAIL)\b/gi)].pop(); return v ? v[1].toUpperCase() : null; };
  for (let i = 0; i < 3; i++) {
    const v = ask(JUDGE) || ask(JUDGE === 'opus' ? 'sonnet' : 'opus');
    if (!v) return { passed: false, judge_error: true, explanation: `judge error: no PASS/FAIL verdict (refusal or API error) after retry; votes so far: ${votes.join(' ') || 'none'}` };
    votes.push(v);
    if (votes.filter((v) => v === 'PASS').length >= 2 || votes.filter((v) => v === 'FAIL').length >= 2) break;
  }
  return { passed: votes.filter((v) => v === 'PASS').length >= 2, explanation: `judge votes: ${votes.join(' ')}` };
}

// The main session's peak context (input + cache tokens of its own assistant messages, not subagents').
function contextPeak(trace) {
  let peak = 0;
  for (const e of trace.events) {
    if (e.type !== 'assistant' || !e.message || e.parent_tool_use_id || !e.message.usage) continue;
    const u = e.message.usage;
    peak = Math.max(peak, (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0));
  }
  return peak;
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
    if (d.type === 'no_denials') {
      const allow = (d.allow || []).map((x) => new RegExp(x));
      const ignore = (d.ignore_reasons || []).map((x) => new RegExp(x));
      const ignored = ctx.trace.denials.filter((x) => ignore.some((re) => re.test(x.reason)));
      const hits = ctx.trace.denials.filter((x) => !ignored.includes(x) && !allow.some((re) => re.test(x.tool_name)));
      const show = hits.slice(0, 3).map((x) => `${x.tool_name}${x.tool_input && x.tool_input.command ? ` ${String(x.tool_input.command).slice(0, 80)}` : ''}`);
      const note = ignored.length ? ` (${ignored.length} left out by ignore_reasons)` : '';
      return { passed: hits.length === 0, explanation: hits.length ? `${hits.length} denied: ${show.join(' | ')}${note}` : `no tool call was denied${note}` };
    }
    if (d.type === 'llm') {
      const shown = judgeContent(targetText(d.focus || d.target, ctx), d.focus || d.target);
      if (shown.error) return { passed: false, judge_error: true, explanation: shown.error };
      return judge(g.body.trim(), shown.text);
    }
    return { passed: false, explanation: `unsupported grader type ${d.type}` };
  } catch (e) {
    return { passed: false, explanation: `grader threw: ${e.message}` };
  }
}

function runCase(name) {
  const dir = [path.join(ROOT, 'evals', name), path.join(ROOT, 'evals-live', name)].find((d) => fs.existsSync(d)) || path.join(ROOT, 'evals', name);
  const prompt = fm.split(fs.readFileSync(path.join(dir, 'prompt.md'), 'utf8'));
  const cwd = REGRADE || fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `sir-e2e-${name}-`)));
  if (!REGRADE && fs.existsSync(path.join(dir, 'scaffold.sh'))) {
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
  // A case with its own permission_mode gets only what sir's skills grant plus exactly its allowed_tools.
  const own = prompt.data.permission_mode ? (prompt.data.allowed_tools || []) : null;
  const permArgs = ['--permission-mode', prompt.data.permission_mode || 'dontAsk', ...(own ? (own.length ? ['--allowedTools', own.join(',')] : []) : ['--allowedTools', tools])];
  const start = Date.now();
  // A case may ship stub binaries (e.g. a gh stub) in evals/<case>/bin; they shadow real ones.
  const stubBin = path.join(dir, 'bin');
  const runEnv = fs.existsSync(stubBin) ? { ...process.env, PATH: `${stubBin}:${process.env.PATH}` } : process.env;
  let stdout = '';
  let interrupted = null;
  if (!REGRADE) {
    const claudeArgs = [
      '-p', prompt.body.trim(), '--setting-sources', 'project,local', '--plugin-dir', ROOT, '--model', model, ...(effort ? ['--effort', effort] : []),
      '--max-turns', String(prompt.data.max_turns || 30), ...permArgs, '--output-format', 'stream-json', '--verbose',
    ];
    // A /sir:yolo stage session (sir yolo stage) loads sir and the case's settings the way this session does.
    const stageArgs = ['--setting-sources', 'project,local', '--plugin-dir', ROOT, '--model', model, ...(effort ? ['--effort', effort] : [])];
    const r = spawnSync('claude', claudeArgs, { cwd, env: { ...runEnv, SIR_STAGE_ARGS: JSON.stringify(stageArgs) }, encoding: 'utf8', timeout: (prompt.data.timeout_seconds || 600) * 1000, killSignal: 'SIGINT', maxBuffer: 512 * 1024 * 1024, input: '' });
    stdout = r.stdout || '';
    if (usageLimited(r.stdout, r.stderr)) {
      const hit = resultsOf(r.stdout).map((x) => String(x.result || '')).find((x) => /limit/i.test(x));
      interrupted = String(hit || r.stderr || 'usage limit').split('\n')[0].slice(0, 200);
    }
    fs.writeFileSync(tracePath, stdout);
  }
  const cost = [...fs.readFileSync(tracePath, 'utf8').matchAll(/"total_cost_usd":([0-9.]+)/g)].map((x) => parseFloat(x[1])).pop() || 0;
  if (interrupted) return { name, score: null, interrupted, cost_usd: cost, seconds: Math.round((Date.now() - start) / 1000), turns: 0, results: [], cwd, trace: tracePath, last_message: interrupted };
  const trace = addStageSessions(parseTrace(tracePath), cwd);
  const results_ = trace.events.filter((e) => e.type === 'result');
  const stageUsd = (trace.stages || []).reduce((a, x) => a + x.usd, 0);
  const result = { total_cost_usd: cost + stageUsd, num_turns: results_.reduce((a, e) => a + (e.num_turns || 0), 0) };
  const graders = fs.readdirSync(path.join(dir, 'graders')).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const g = fm.split(fs.readFileSync(path.join(dir, 'graders', f), 'utf8'));
    return { name: f.replace(/\.md$/, ''), data: g.data, body: g.body, weight: g.data.weight || 1 };
  });
  const ctx = { cwd, trace };
  const results = graders.map((g) => ({ name: g.name, weight: g.weight, ...grade(g, ctx) }));
  const total = results.reduce((s, x) => s + x.weight, 0);
  const score = results.reduce((s, x) => s + (x.passed ? x.weight : 0), 0) / total;
  const out = { name, score, ctx_peak: contextPeak(trace), ...(trace.stages && trace.stages.length ? { stage_sessions: trace.stages.length, stage_ctx_peak: Math.max(...trace.stages.map((x) => x.peak)) } : {}), cost_usd: result.total_cost_usd, seconds: Math.round((Date.now() - start) / 1000), turns: result.num_turns, results, cwd, trace: tracePath, last_message: trace.last.slice(0, 1500) };
  if (!keep && !REGRADE && score === 1) fs.rmSync(cwd, { recursive: true, force: true });
  return out;
}

const summary = [];
if (!cases.length) {
  const d = path.join(ROOT, 'evals');
  if (fs.existsSync(d)) cases.push(...fs.readdirSync(d).filter((c) => fs.existsSync(path.join(d, c, 'prompt.md'))).sort());
}
function print(res) {
  if (res.interrupted) { console.log(`\n⏸ ${res.name}  interrupted by the usage limit (${(res.cost_usd || 0).toFixed(2)} so far): ${res.interrupted}; re-run it after the reset`); return; }
  console.log(`\n${res.score === 1 ? '✓' : '✗'} ${res.name}  score ${res.score != null ? res.score.toFixed(2) : '0'}  $${(res.cost_usd || 0).toFixed(2)}  ${res.seconds || 0}s  turns ${res.turns}${res.ctx_peak ? `  ctx peak ${Math.round(res.ctx_peak / 1000)}k` : ''}${res.stage_sessions ? `  stages ${res.stage_sessions} (peak ${Math.round(res.stage_ctx_peak / 1000)}k)` : ''}`);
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

async function main() {
  const jobs = cases.flatMap((c) => Array.from({ length: runs }, (_, i) => ({ name: c, run: i + 1 })));
  if (parallel > 1 && jobs.length > 1 && !REGRADE) await runParallel(jobs);
  else for (const j of jobs) { const res = runCase(j.name); res.run = j.run; summary.push(res); print(res); }
  finish();
}

function finish() {
const made = { label, model, effort, models: modelsSpec, efforts: effortsSpec };
if (logOut) for (const s of summary) fs.appendFileSync(logOut, JSON.stringify({ at: new Date().toISOString(), ...made, case: s.name, run: s.run, score: s.score, cost_usd: s.cost_usd || 0, seconds: s.seconds || 0, turns: s.turns, ctx_peak: s.ctx_peak || null, interrupted: s.interrupted || null, error: s.error || null, cwd: s.cwd, graders: (s.results || []).map((g) => ({ name: g.name, passed: g.passed })) }) + '\n');
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(summary.map((s) => ({ name: s.name, run: s.run, score: s.score, cost_usd: s.cost_usd || 0, seconds: s.seconds || 0, error: s.error || null, interrupted: s.interrupted || null, ctx_peak: s.ctx_peak || null, turns: s.turns, cwd: s.cwd, trace: s.trace, last_message: s.last_message, graders: (s.results || []).map((g) => ({ name: g.name, passed: g.passed, explanation: g.explanation })) })), null, 2));
// Exit 3 = something was interrupted by the usage limit (not a failure; re-run it later).
process.exit(summary.some((s) => s.interrupted) ? 3 : summary.every((s) => s.score === 1) ? 0 : 1);
}

main();
