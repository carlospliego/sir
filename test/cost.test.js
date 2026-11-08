'use strict';
// GAPS.md G3: an honest cost metric. Usage is priced in USD per model tier (cache reads and writes at their own
// rates, not as full input tokens), a task is charged only for its own window of the session plus its own
// subagents (not the whole session), and metrics and the build budget report USD.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, tmpdir } = require('./helpers');
const pricing = require('../lib/pricing');
const trace = require('../lib/trace');

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''} ${a} ≈ ${b}`);
const M = 1e6;

test('pricing: each tier at its own rates; cache reads and writes are not full input tokens', () => {
  assert.equal(pricing.tierOf('claude-opus-5-5'), 'opus');
  assert.equal(pricing.tierOf('claude-sonnet-5-5'), 'sonnet');
  assert.equal(pricing.tierOf('claude-haiku-5-5'), 'haiku');
  assert.equal(pricing.tierOf('claude-fable-5-1'), 'fable');
  assert.equal(pricing.tierOf('claude-mythos-5-1'), 'fable');
  assert.equal(pricing.tierOf('<synthetic>'), null);
  assert.equal(pricing.tierOf(undefined), null);
  // One million of each, on Opus: input $4, output $20, cache read $0.20, 5m write $5 (1.25×), 1h write $8 (2×).
  near(pricing.usd({ input_tokens: M }, 'claude-opus-5-5'), 4);
  near(pricing.usd({ output_tokens: M }, 'claude-opus-5-5'), 20);
  near(pricing.usd({ cache_read_input_tokens: M }, 'claude-opus-5-5'), 0.2);
  near(pricing.usd({ cache_creation_input_tokens: M, cache_creation: { ephemeral_5m_input_tokens: M, ephemeral_1h_input_tokens: 0 } }, 'claude-opus-5-5'), 5);
  near(pricing.usd({ cache_creation_input_tokens: M, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: M } }, 'claude-opus-5-5'), 8);
  near(pricing.usd({ cache_creation_input_tokens: M }, 'claude-opus-5-5'), 5, 'no TTL split: the 5-minute rate');
  near(pricing.usd({ input_tokens: M, output_tokens: M }, 'claude-sonnet-5-5'), 12);
  near(pricing.usd({ input_tokens: M, output_tokens: M, speed: 'fast' }, 'claude-opus-5-5'), 48, 'fast mode is 2×');
  assert.equal(pricing.usd({ input_tokens: M }, 'unknown-model'), null);
  // The old metric's failure: a cache-heavy Opus turn read as 101M "tokens" costs about $24, not $404.
  near(pricing.usd({ input_tokens: M, cache_read_input_tokens: 100 * M }, 'claude-opus-5-5'), 24);
});

function transcript(lines) {
  const f = path.join(tmpdir('cost-tr-'), 't.jsonl');
  fs.writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  return f;
}
const msg = (id, at, model, usage) => ({ type: 'assistant', timestamp: at, message: { id, model, usage } });

test('sessionTokens prices each message by its own model, deduplicated, optionally within a time window', () => {
  const f = transcript([
    msg('a', '2026-11-08T10:00:00Z', 'claude-opus-5-5', { input_tokens: M }),
    msg('a', '2026-11-08T10:00:00Z', 'claude-opus-5-5', { input_tokens: M }),
    msg('b', '2026-11-08T11:00:00Z', 'claude-sonnet-5-5', { output_tokens: M }),
    msg('c', '2026-11-08T12:00:00Z', '<synthetic>', { input_tokens: 5 }),
  ]);
  const all = trace.sessionTokens(f);
  assert.equal(all.total, 2 * M + 5, 'raw total is kept for comparison');
  near(all.usd, 4 + 10);
  assert.equal(all.unpriced_tokens, 5);
  const late = trace.sessionTokens(f, { from: Date.parse('2026-11-08T10:30:00Z'), to: Date.parse('2026-11-08T11:30:00Z') });
  assert.equal(late.total, M);
  near(late.usd, 10);
});

test('trace rows record the transcript they priced, so a task can be charged later', () => {
  const dir = initRepo({});
  const f = transcript([msg('a', '2026-11-08T10:00:00Z', 'claude-opus-5-5', { input_tokens: M })]);
  const stop = trace.span({ cwd: dir, session_id: 's', hook_event_name: 'Stop', transcript_path: f });
  assert.equal(stop.transcript, f);
  near(stop.tokens.usd, 4);
  const sub = trace.span({ cwd: dir, session_id: 's', hook_event_name: 'SubagentStop', agent_id: 'g', agent_transcript_path: f });
  assert.equal(sub.transcript, f);
  near(sub.tokens.usd, 4);
});

test('receipt: a task is charged for its own window of the session plus its own subagents, not the whole session', () => {
  const dir = initRepo({});
  const runs = path.join(dir, '.sir/runs');
  fs.mkdirSync(runs, { recursive: true });
  // One session works two tasks in turn: A from 10:00 to 11:00, B from 11:00 on.
  const main = transcript([
    msg('m1', '2026-11-08T09:00:00Z', 'claude-opus-5-5', { input_tokens: 5 * M }), // before either task
    msg('m2', '2026-11-08T10:10:00Z', 'claude-opus-5-5', { input_tokens: M }), // A
    msg('m3', '2026-11-08T11:10:00Z', 'claude-opus-5-5', { input_tokens: 2 * M }), // B
  ]);
  const agentA = transcript([msg('v1', '2026-11-08T10:20:00Z', 'claude-sonnet-5-5', { output_tokens: M })]);
  const rows = [
    { ts: '2026-11-08T10:05:00Z', session: 's', event: 'tool', task_id: 'DEMO-001' },
    { ts: '2026-11-08T10:30:00Z', session: 's', event: 'subagent_stop', agent_id: 'v1', task_id: 'DEMO-001', transcript: agentA, tokens: trace.sessionTokens(agentA) },
    { ts: '2026-11-08T11:05:00Z', session: 's', event: 'tool', task_id: 'DEMO-002' },
    { ts: '2026-11-08T12:00:00Z', session: 's', event: 'stop', transcript: main, tokens: trace.sessionTokens(main) },
  ];
  fs.writeFileSync(path.join(runs, 'traces.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const ctx = require('../lib/work').context(dir);
  const a = trace.taskCost(ctx, 'DEMO-001', { from: Date.parse('2026-11-08T10:00:00Z'), to: Date.parse('2026-11-08T11:00:00Z') });
  near(a.usd, 4 + 10, 'A: its window of the session ($4) plus its verifier ($10)');
  assert.equal(a.tokens, 2 * M);
  const b = trace.taskCost(ctx, 'DEMO-002', { from: Date.parse('2026-11-08T11:00:00Z'), to: Date.parse('2026-11-08T12:00:00Z') });
  near(b.usd, 8, 'B: only its own window; A\'s verifier and the time before are not B\'s');
  assert.ok(a.usd + b.usd < trace.sessionTokens(main).usd + 10, 'together less than the whole session');
});

test('receipt write stores the task cost in USD; the receipt schema allows it', () => {
  const dir = initRepo({});
  cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'One', goal: 'A goal that is long enough.', acceptance_criteria: ['returns 2 for subtract(5, 3)'] })]);
  const runs = path.join(dir, '.sir/runs');
  const started = new Date(Date.now() - 60e3).toISOString();
  fs.mkdirSync(path.join(runs, 'tasks', 'DEMO-001'), { recursive: true });
  fs.writeFileSync(path.join(runs, 'tasks', 'DEMO-001', 'state.json'), JSON.stringify({ task_id: 'DEMO-001', step: 'verifying', history: [{ step: 'surveying', at: started }] }));
  const main = transcript([
    msg('old', new Date(Date.now() - 3600e3).toISOString(), 'claude-opus-5-5', { input_tokens: 9 * M }),
    msg('now', new Date(Date.now() - 30e3).toISOString(), 'claude-opus-5-5', { input_tokens: M }),
  ]);
  fs.writeFileSync(path.join(runs, 'traces.jsonl'), [
    { ts: new Date(Date.now() - 50e3).toISOString(), session: 's', event: 'tool', task_id: 'DEMO-001' },
    { ts: new Date(Date.now() - 20e3).toISOString(), session: 's', event: 'stop', transcript: main, tokens: trace.sessionTokens(main) },
  ].map((r) => JSON.stringify(r)).join('\n') + '\n');
  cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify({ results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'e' }] })]);
  const w = cli(dir, ['receipt', 'write', 'DEMO-001', '--json', '{}']);
  assert.equal(w.code, 0, w.stdout + w.stderr);
  const r = JSON.parse(fs.readFileSync(path.join(runs, 'receipts', 'DEMO-001.json'), 'utf8'));
  near(r.cost.usd, 4, 'only the task window: not the 9M tokens from an hour before');
  assert.equal(r.cost.actual_tokens, M);
});

test('metrics report USD per accepted change from priced receipts only, and say how many', () => {
  const dir = initRepo({});
  const runs = path.join(dir, '.sir/runs');
  fs.mkdirSync(path.join(runs, 'receipts'), { recursive: true });
  for (const t of ['Alpha', 'Bravo', 'Charlie']) cli(dir, ['task', 'add', '--json', JSON.stringify({ title: t, goal: 'A goal that is long enough.', acceptance_criteria: ['returns 2 for subtract(5, 3)'] })]);
  const put = (id, cost) => fs.writeFileSync(path.join(runs, 'receipts', `${id}.json`), JSON.stringify({ task_id: id, created: new Date().toISOString(), status: 'verified', retries: 0, cost }));
  put('DEMO-001', { tool_calls: 1, actual_tokens: 1000, usd: 2 });
  put('DEMO-002', { tool_calls: 1, actual_tokens: 3000, usd: 4 });
  put('DEMO-003', { tool_calls: 1, actual_tokens: 900000000 }); // an old receipt: whole-session tokens, no USD
  const m = require('../lib/metrics').compute(dir).metrics;
  assert.equal(m.usd_per_accepted_change, 3);
  assert.equal(m.accepted_changes_priced, 2);
  assert.equal(m.tokens_per_accepted_change, 2000, 'tokens come from priced receipts too, so old whole-session totals drop out');
});

test('build budget reports USD (sessions plus subagents) and stops at build.budget.max_usd', () => {
  const dir = initRepo({});
  fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work/briefs/calc.md'), '# Calc\n');
  assert.equal(cli(dir, ['build', 'start', 'calc', '--brief', 'work/briefs/calc.md']).code, 0);
  const at = (s) => new Date(Date.now() + s * 1000).toISOString();
  fs.writeFileSync(path.join(dir, '.sir/runs/traces.jsonl'), [
    { ts: at(1), session: 's', event: 'subagent_stop', agent_id: 'g', tokens: { total: 10, usd: 1.5 } },
    { ts: at(2), session: 's', event: 'stop', tokens: { total: 100, usd: 2 } },
    { ts: at(3), session: 's', event: 'stop', tokens: { total: 200, usd: 3 } },
  ].map((r) => JSON.stringify(r)).join('\n') + '\n');
  let b = cli(dir, ['build', 'budget', 'calc']).json;
  near(b.used.usd, 4.5);
  assert.equal(b.limits.max_usd, null);
  fs.appendFileSync(path.join(dir, '.sir/config.yaml'), 'build:\n  budget:\n    max_usd: 4\n');
  assert.equal(cli(dir, ['config', 'validate']).code, 0);
  b = cli(dir, ['build', 'budget', 'calc']).json;
  assert.deepEqual(b.over, ['max_usd']);
});

test('/gaps evidence shows USD per accepted change and how many receipts were priced', () => {
  const { evidenceMarkdown } = require('../scripts/gaps');
  const base = { tasks: 1, verdicts: 1, non_pass: 0, refuted: 0, reverified_tasks: 0, retro_runs: 0, repeat_incident_rate: 0.5 };
  const md = evidenceMarkdown({ repos: [
    { repo: 'new', ...base, usd_per_accepted_change: 2.5, accepted_changes: 4, accepted_changes_priced: 3 },
    { repo: 'old', ...base, usd_per_accepted_change: null, accepted_changes: 69, accepted_changes_priced: 0 },
  ], evals: null }, '2026-11-08');
  assert.match(md, /\| USD \/ accepted change \|/);
  assert.match(md, /\| new \|.*\| \$2\.50 \(3 of 4 priced\) \|/);
  assert.match(md, /\| old \|.*\| — \(0 of 69 priced\) \|/);
});
