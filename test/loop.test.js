'use strict';
// `sir loop <slug>` (lib/loop.js): a build run unattended, one fresh headless session per stage, stopping on
// anything it does not expect. The stage sessions are stubbed: the unit tests inject them, the CLI test puts a
// stub `claude` on SIR_CLAUDE.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, tmpdir } = require('./helpers');
const loop = require('../lib/loop');

const ok = (over = {}) => ({ exit: 0, error: null, usd: 1.5, permission_denials: [], session: 's', seconds: 1, ...over });

// A fake build: each stage session pops the next status off the list.
function fake(statuses, stageResults = []) {
  const calls = { stages: [], stops: [], logs: [] };
  let i = 0;
  const deps = {
    status: () => statuses[Math.min(i, statuses.length - 1)],
    stage: (cwd, args) => { calls.stages.push(args); const r = stageResults[calls.stages.length - 1] || ok(); i++; return r; },
    stop: (cwd, slug, o) => { calls.stops.push(o); },
    log: (cwd, slug, row) => calls.logs.push(row),
    say: () => {},
  };
  return { deps, calls };
}
const S = (next, detail = null, extra = {}) => ({ ok: true, next, detail, budget: { used: { usd: 0 }, limits: { max_usd: null } }, ...extra });

test('loop: runs one fresh headless session per stage until status says done, in auto mode with nobody to answer prompts, never --bare', () => {
  const { deps, calls } = fake([S('do', 'DEMO-001'), S('do', 'DEMO-002'), S('review'), S('fix', 'r1'), S('ship'), S('done')]);
  const r = loop.run('/x', 'feat-x', { deps });
  assert.equal(r.ok, true);
  assert.equal(r.next, 'done');
  assert.equal(calls.stages.length, 5);
  assert.equal(r.usd, 7.5);
  assert.equal(calls.logs.length, 5, 'every stage is logged');
  const a = calls.stages[0];
  assert.deepEqual(a.slice(0, 2), ['-p', '/sir:build feat-x --once']);
  assert.equal(a[a.indexOf('--permission-mode') + 1], 'auto');
  assert.equal(a[a.indexOf('--permission-prompts') + 1], 'none');
  assert.ok(!a.includes('--bare'), '--bare skips sir\'s hooks: the gate would be off');
  assert.ok(!a.includes('--dangerously-skip-permissions'));
});

test('loop: never runs the plan stage (it asks the build\'s questions) and says how to run it', () => {
  const { deps, calls } = fake([S('plan', 'spec')]);
  const r = loop.run('/x', 'feat-x', { deps });
  assert.equal(r.ok, false);
  assert.equal(calls.stages.length, 0);
  assert.match(r.reason, /\/sir:build feat-x --once/);
});

test('loop: a stopped build or a failed session ends it without a retry; a denial is reported and the build goes on while it progresses', () => {
  const stopped = fake([S('do', 'DEMO-001'), S('stopped', 'DEMO-001: AC2 exhausted')]);
  const a = loop.run('/x', 'feat-x', { deps: stopped.deps });
  assert.equal(a.ok, false);
  assert.match(a.reason, /AC2 exhausted/);
  assert.equal(stopped.calls.stages.length, 1);

  const failed = fake([S('do', 'DEMO-001'), S('do', 'DEMO-002')], [ok({ exit: 1, error: 'usage limit reached' })]);
  const b = loop.run('/x', 'feat-x', { deps: failed.deps });
  assert.equal(b.ok, false);
  assert.match(b.reason, /failed \(exit 1: usage limit reached\)/);
  assert.equal(failed.calls.stages.length, 1, 'no retry');

  const denied = fake([S('do', 'DEMO-001'), S('do', 'DEMO-002'), S('done')], [ok({ permission_denials: ['Bash', 'Bash'] })]);
  const c = loop.run('/x', 'feat-x', { deps: denied.deps });
  assert.equal(c.ok, true, 'a routed-around deny is not a stop; one the stage cannot route around stops the build itself');
  assert.deepEqual(c.stages[0].permission_denials, ['Bash', 'Bash']);
  assert.equal(denied.calls.stages.length, 2);
});

test('loop: the same stage twice stops the build as no progress; --max-stages caps it', () => {
  const same = fake([S('do', 'DEMO-001'), S('do', 'DEMO-001')]);
  const r = loop.run('/x', 'feat-x', { deps: same.deps });
  assert.equal(r.ok, false);
  assert.equal(same.calls.stages.length, 1);
  assert.deepEqual(same.calls.stops, [{ reason: 'no progress at do: DEMO-001', stage: 'do' }]);

  const many = fake([S('do', 'A'), S('do', 'B'), S('do', 'C'), S('do', 'D')]);
  const m = loop.run('/x', 'feat-x', { deps: many.deps, maxStages: 2 });
  assert.equal(m.ok, false);
  assert.equal(many.calls.stages.length, 2);
  assert.match(m.reason, /ran 2 stages/);
});

test('loop: a build budget in dollars caps each session at what is left of it', () => {
  const { deps, calls } = fake([S('do', 'A', { budget: { used: { usd: 12.345 }, limits: { max_usd: 40 } } }), S('done')]);
  loop.run('/x', 'feat-x', { deps });
  const a = calls.stages[0];
  assert.equal(a[a.indexOf('--max-budget-usd') + 1], '27.66');
  assert.ok(!loop.stageArgs('x').includes('--max-budget-usd'), 'no budget, no cap');
});

test('sir loop CLI: an unknown build is refused; a stage that changes nothing stops the build as no progress', () => {
  const dir = initRepo({ 'src/a.js': 'x' });
  assert.equal(cli(dir, ['loop']).code, 2);
  const none = cli(dir, ['loop', 'nope']);
  assert.equal(none.code, 1);
  assert.equal(none.json.ok, false);

  // A build past its plan stage: start it, then plan it the way build.test.js does.
  fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work/briefs/feat-x.md'), '# Feat X\n\nAdd first().\n');
  fs.writeFileSync(path.join(dir, '.gitignore'), '.sir/runs/\n');
  assert.equal(cli(dir, ['build', 'start', 'feat-x', '--brief', 'work/briefs/feat-x.md']).code, 0);
  assert.equal(cli(dir, ['plan', 'new', 'feature', 'feat-x']).code, 0);
  const d = path.join(dir, 'work/specs/feat-x');
  fs.writeFileSync(path.join(d, 'spec.md'), '# Feat X — spec\n\n## User stories\n### US-1 — One thing\nAs a caller, I want one thing, so that it works.\n\nAcceptance criteria:\n- AC-1.1: first() returns 1\n');
  assert.equal(cli(dir, ['plan', 'approve', 'feat-x', 'spec']).code, 0);
  fs.writeFileSync(path.join(d, 'plan.md'), '# Feat X — plan\n\nAdd first() to src/a.js.\n');
  assert.equal(cli(dir, ['plan', 'approve', 'feat-x', 'plan']).code, 0);
  fs.writeFileSync(path.join(d, 'tasks.json'), JSON.stringify({ feature: 'feat-x', spec: 'spec.md', tasks: [{ id: 'T-01', title: 'Add first', goal: 'Export first() from src/a.js.', story_refs: ['US-1'], covers: ['AC-1.1'], acceptance_criteria: ['first() returns 1'], depends_on: [], complexity: 'S' }] }));
  assert.equal(cli(dir, ['plan', 'import', 'feat-x']).code, 0);
  assert.equal(cli(dir, ['build', 'status', 'feat-x']).json.next, 'do');

  const stubDir = tmpdir('claude-stub-');
  const argsFile = path.join(stubDir, 'args.json');
  const stub = path.join(stubDir, 'claude');
  fs.writeFileSync(stub, `#!/usr/bin/env node\nrequire('fs').writeFileSync(${JSON.stringify(argsFile)}, JSON.stringify(process.argv.slice(2)));\nprocess.stdout.write(JSON.stringify({ type: 'result', is_error: false, total_cost_usd: 0.42, permission_denials: [], session_id: 'stub' }) + '\\n');\n`);
  fs.chmodSync(stub, 0o755);
  const r = cli(dir, ['loop', 'feat-x'], undefined, { SIR_CLAUDE: stub });
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.json.reason, /no progress at do: DEMO-001/);
  assert.equal(r.json.stages.length, 1);
  assert.equal(r.json.stages[0].usd, 0.42);
  assert.deepEqual(JSON.parse(fs.readFileSync(argsFile, 'utf8')).slice(0, 2), ['-p', '/sir:build feat-x --once']);
  assert.equal(cli(dir, ['build', 'status', 'feat-x']).json.next, 'stopped', 'recorded as a build stop, which /sir:build resumes');
  assert.equal(fs.readFileSync(path.join(dir, '.sir/runs/build/feat-x/loop.jsonl'), 'utf8').trim().split('\n').length, 1);
});

test('/sir:build --once runs one stage and ends, and its report names sir loop', () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'skills', 'build', 'SKILL.md'), 'utf8');
  assert.match(s, /`--once`[^\n]*one stage/);
  assert.match(s, /sir\.js" loop <slug>/);
});
