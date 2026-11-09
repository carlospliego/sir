'use strict';
// End-to-end, deterministic: one feature goes spec → plan check → import → claim → worktree → change →
// checks → verification → receipt → done → ship → push → PR → shipped, in one repo with a real `origin`,
// through the real CLI and the real hook dispatcher (`hooks/bin/sir-hook.js <event>`, fed the JSON
// Claude Code sends). Only the model is missing: the test plays its part with fixed inputs.
// Unit tests cover each piece; this proves they still fit together.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { initRepo, cli, git, hook, tmpdir, gitEnv } = require('../helpers');

const STUB = path.join(__dirname, '..', 'fixtures', 'gh-stub');
const env = () => ({ ...gitEnv(), PATH: `${STUB}:${process.env.PATH}` });
const SESSION = 'e2e-session-1';

const SPEC = `# Subtract — spec

## Problem
Callers re-implement subtraction because src/math.js only exports add.

## User stories
### US-1 — Subtract two numbers
As a caller, I want subtract(a, b) from src/math.js, so that I stop re-implementing it.

Acceptance criteria:
- AC-1.1: subtract(5, 3) returns 2
`;
const TASKS = {
  feature: 'subtract', spec: 'spec.md', tasks: [{
    id: 'T-01', title: 'Add subtract', goal: 'Export subtract(a, b) from src/math.js.', story_refs: ['US-1'],
    covers: ['AC-1.1'], acceptance_criteria: ['subtract(5, 3) returns 2'], depends_on: [], complexity: 'S',
    plan: '1. Add subtract to src/math.js\n2. Add a test',
  }],
};

// Run one hook event through the dispatcher, as Claude Code does from hooks/hooks.json.
function fire(event, dir, extra = {}) {
  const r = hook('sir-hook.js', { hook_event_name: event, session_id: SESSION, cwd: dir, ...extra });
  assert.equal(r.code, 0, `${event} hook exited ${r.code}: ${r.stderr}`);
  return r;
}
const gate = (dir, command) => fire('PreToolUse', dir, { tool_name: 'Bash', tool_input: { command } });
const decision = (r) => (r.json && r.json.hookSpecificOutput ? r.json.hookSpecificOutput.permissionDecision : 'none');

test('e2e: one feature from spec to shipped PR through the CLI and hooks', () => {
  // --- a Node repo with history and an origin, then /sir:init's scaffold ---
  const dir = initRepo({
    'package.json': JSON.stringify({ name: 'e2e-app', version: '1.0.0', scripts: { test: 'node --test' } }, null, 2) + '\n',
    'CHANGELOG.md': '# Changelog\n\n## [Unreleased]\n\n## [1.0.0] — 2026-01-01\n- first\n',
    'src/math.js': 'exports.add = (a, b) => a + b;\n',
    'test/math.test.js': "const test = require('node:test');\nconst assert = require('node:assert');\nconst { add } = require('../src/math');\ntest('add', () => assert.equal(add(1, 2), 3));\n",
  });
  const remote = path.join(tmpdir(), 'origin.git');
  git(path.dirname(remote), 'init', '-q', '--bare', '-b', 'main', remote);
  git(dir, 'remote', 'add', 'origin', remote);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  assert.equal(cli(dir, ['init', 'verify']).code, 0, 'init artifacts present');
  assert.equal(cli(dir, ['config', 'validate']).code, 0);
  assert.equal(cli(dir, ['config', 'get', 'checks.test']).json.value, 'npm test');
  // Enforce mode, so the gate's asks and the ship-session exemption are visible.
  fs.writeFileSync(path.join(dir, '.sir/policy.yaml'), 'version: 1\nmode: enforce\n');

  // --- session start: the spine is silent with no active task ---
  fire('SessionStart', dir, { source: 'startup' });

  // --- plan: spec + tasks → check → import ---
  assert.equal(cli(dir, ['plan', 'new', 'feature', 'subtract']).code, 0);
  const specDir = path.join(dir, 'work/specs/subtract');
  fs.writeFileSync(path.join(specDir, 'spec.md'), SPEC);
  assert.equal(cli(dir, ['plan', 'approve', 'subtract', 'spec']).code, 0, 'spec gate recorded');
  fs.writeFileSync(path.join(specDir, 'plan.md'), '# Subtract — implementation plan\n\n## Approach\nAdd subtract next to add in src/math.js.\n');
  assert.equal(cli(dir, ['plan', 'approve', 'subtract', 'plan']).code, 0, 'plan gate recorded');
  assert.equal(cli(dir, ['plan', 'status', 'subtract']).json.next, 'tasks', 'a resumed plan session starts at the tasks phase');
  fs.writeFileSync(path.join(specDir, 'tasks.json'), JSON.stringify(TASKS, null, 2));
  const chk = cli(dir, ['plan', 'check', 'subtract']);
  assert.equal(chk.code, 0, chk.stdout);
  const imp = cli(dir, ['plan', 'import', 'subtract']);
  assert.equal(imp.code, 0, imp.stdout);
  assert.equal(cli(dir, ['plan', 'status', 'subtract']).json.next, 'done');
  assert.equal(cli(dir, ['task', 'validate', 'DEMO-001']).code, 0);

  // --- pick up the task: next → claim → active ---
  const next = cli(dir, ['task', 'next', '--session', SESSION]).json;
  assert.deepEqual(next.pick, ['DEMO-001'], JSON.stringify(next));
  assert.equal(cli(dir, ['task', 'claim', 'DEMO-001', '--session', SESSION]).code, 0);
  assert.equal(cli(dir, ['task', 'claim', 'DEMO-001', '--session', 'someone-else']).code !== 0, true, 'a second session cannot claim it');
  cli(dir, ['task', 'active', 'DEMO-001', '--session', SESSION]);
  const spine = fire('SessionStart', dir, { source: 'resume' });
  assert.match(spine.json.hookSpecificOutput.additionalContext, /Active task: DEMO-001/);

  // --- the gate on the main checkout: destructive and default-branch actions are denied ---
  assert.equal(decision(gate(dir, 'git push --force origin main')), 'deny');
  assert.equal(decision(gate(dir, 'git commit -m "x"')), 'deny', 'no commits on the default branch');
  assert.equal(decision(gate(dir, 'rm -rf src')), 'deny');
  assert.equal(decision(gate(dir, 'cat .env')), 'deny');
  assert.equal(decision(gate(dir, 'git status')), 'none');
  assert.equal(decision(gate(dir, 'gh pr merge 1 --merge')), 'ask');
  for (const c of ['git status', 'git push origin feat', 'gh pr create --fill']) assert.notEqual(decision(gate(dir, c)), 'allow', 'the gate never allows');

  // --- implement in an isolated worktree ---
  const pre = cli(dir, ['git', 'preflight', '--no-fetch']);
  assert.equal(pre.code, 0, pre.stdout);
  const base = git(dir, 'rev-parse', 'HEAD');
  const wt = path.join(dir, '.claude', 'worktrees', 'demo-001');
  // As /sir:do Step 4: the worktree is cut from the recorded base explicitly, never from origin/<default>.
  git(dir, 'worktree', 'add', '-q', wt, '-b', 'worktree-demo-001', base);
  assert.equal(git(wt, 'rev-parse', 'HEAD'), base);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'implementing', worktree: wt, branch: 'worktree-demo-001', base_commit: base })]);
  const stopMid = fire('Stop', dir);
  assert.equal(stopMid.json && stopMid.json.decision, 'block', 'done-gate holds a mid-run stop');
  assert.equal(fire('Stop', dir, { stop_hook_active: true }).stdout, '', 'and only once');
  fs.writeFileSync(path.join(wt, 'src/math.js'), 'exports.add = (a, b) => a + b;\nexports.subtract = (a, b) => a - b;\n');
  fs.writeFileSync(path.join(wt, 'test/subtract.test.js'), "const test = require('node:test');\nconst assert = require('node:assert');\nconst { subtract } = require('../src/math');\ntest('subtract', () => assert.equal(subtract(5, 3), 2));\n");
  fire('PostToolUse', dir, { tool_name: 'Write', tool_input: { file_path: path.join(wt, 'src/math.js') }, tool_response: {} });

  // --- checks in the worktree ---
  const checks = cli(dir, ['checks', 'run', 'all', '--task', 'DEMO-001', '--cwd', wt]);
  assert.equal(checks.code, 0, checks.stdout);

  // --- verification: plan, agent returns validated, verdicts recorded ---
  cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'verifying' })]);
  const vp = cli(dir, ['verify', 'plan', 'DEMO-001']).json;
  assert.equal(vp.trivial, false);
  assert.equal(vp.acs[0].method, 'verifier+refuter');
  const verifierReturn = '```json\n{"task_id":"DEMO-001","ac_index":1,"verdict":"PASS","evidence":"node -e \\"require(\'./src/math\').subtract(5,3)\\" prints 2","file":"src/math.js","line":2,"confidence":"high"}\n```';
  assert.equal(cli(dir, ['return', 'check', 'ac-verifier', '--json', verifierReturn]).code, 0);
  assert.equal(fire('SubagentStop', dir, { agent_type: 'sir:ac-verifier', last_assistant_message: verifierReturn }).json, null, 'a valid verifier return ends the agent');
  const sub = fire('SubagentStop', dir, { agent_type: 'sir:ac-refuter', last_assistant_message: 'Looks fine to me.' });
  assert.equal(sub.json && sub.json.decision, 'block', 'malformed agent return is sent back');
  assert.equal(fire('SubagentStop', dir, { agent_type: 'sir:ac-refuter', last_assistant_message: '```json\n{"task_id":"DEMO-001","ac_index":1,"result":"CONFIRMED","evidence":"subtract(5,3) === 2","file":"src/math.js","line":2}\n```' }).stdout, '');
  const rec = cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify({ results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'subtract(5, 3) === 2 (src/math.js:2)' }] })]);
  assert.equal(rec.code, 0, rec.stdout);
  assert.equal(rec.json.all_pass, true);

  // --- receipt → done → release ---
  const rcpt = cli(dir, ['receipt', 'write', 'DEMO-001', '--json', JSON.stringify({ decisions: ['kept add() unchanged'] })]);
  assert.equal(rcpt.code, 0, rcpt.stdout);
  assert.equal(rcpt.json.receipt.status, 'verified');
  assert.ok(rcpt.json.receipt.files_changed.includes('src/math.js'));
  assert.equal(cli(dir, ['task', 'done', 'DEMO-001']).code, 0);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'done' })]);
  cli(dir, ['task', 'active', '--clear']);
  assert.equal(cli(dir, ['task', 'release', 'DEMO-001', '--session', SESSION]).code, 0);
  assert.equal(fire('Stop', dir).stdout, '', 'nothing in flight: stop is free');
  assert.match(fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8'), /- \[x\] `DEMO-001`/);

  // --- ship: plan → prepare → commit → verify → push (ship-session exemption) → PR → shipped ---
  const mainBefore = git(dir, 'rev-parse', 'main');
  const sp = cli(dir, ['ship', 'plan'], undefined, env()).json;
  assert.equal(sp.ok, true, JSON.stringify(sp.blockers));
  const branch = sp.branch;
  assert.equal(sp.versioning.next, '1.0.1');
  const prep = cli(dir, ['ship', 'prepare'], undefined, env());
  assert.equal(prep.code, 0, prep.stdout);
  assert.deepEqual(prep.json.merged, ['worktree-demo-001']);
  assert.ok(!prep.json.staged.some((f) => f.startsWith('.sir/runs/')), 'machine state is never staged');
  const commit = cli(dir, ['ship', 'commit', '--json', JSON.stringify({ message: 'release 1.0.1: DEMO-001 — Add subtract' })], undefined, env());
  assert.equal(commit.code, 0, commit.stdout);
  const sv = cli(dir, ['ship', 'verify', '--branch', branch]);
  assert.equal(sv.code, 0, JSON.stringify(sv.json && sv.json.checks.filter((c) => !c.ok)));
  assert.equal(git(dir, 'rev-parse', 'main'), mainBefore, 'main is never committed to');
  assert.equal(decision(gate(dir, `git push -u origin ${branch}`)), 'ask', 'outside a ship session, a push asks');
  assert.equal(cli(dir, ['ship', 'marker', 'set', '--branch', branch, '--session', SESSION]).code, 0);
  assert.equal(decision(gate(dir, `git push -u origin ${branch}`)), 'none', 'the shipped branch pushes without a prompt');
  assert.equal(decision(gate(dir, 'git push -u origin some-other-branch')), 'ask', 'only the shipped branch');
  git(dir, 'push', '-q', '-u', 'origin', branch);
  const url = execFileSync(path.join(STUB, 'gh'), ['pr', 'create', '--base', 'main', '--head', branch, '--title', 't'], { cwd: dir, encoding: 'utf8' }).trim();
  const shipped = cli(dir, ['ship', 'shipped', '--branch', branch, '--pr-url', url], undefined, env());
  assert.equal(shipped.code, 0, shipped.stdout);
  assert.ok(shipped.json.predicates.every((p) => p.ok), JSON.stringify(shipped.json.predicates));
  assert.equal(git(remote, 'rev-parse', branch), git(dir, 'rev-parse', 'HEAD'));
  cli(dir, ['ship', 'marker', 'clear']);
  assert.equal(fs.readFileSync(path.join(dir, 'src/math.js'), 'utf8').includes('subtract'), true, 'the change landed on the ship branch');

  // --- compaction and the records the session left behind ---
  fire('PreCompact', dir, { trigger: 'auto' });
  assert.ok(fs.existsSync(path.join(dir, '.sir/runs/compactions.jsonl')), 'compaction recorded');
  const log = cli(dir, ['policy', 'log', '--tail', '50']).json;
  assert.ok(JSON.stringify(log).includes('git-push-force'), 'gate decisions are logged');
  const tr = cli(dir, ['trace', 'summary', '--session', SESSION]);
  assert.equal(tr.code, 0, tr.stdout);
  const m = cli(dir, ['metrics']);
  assert.equal(m.code, 0, m.stdout);
  assert.equal(cli(dir, ['retro', 'signals']).code, 0);
  assert.equal(cli(dir, ['ship', 'cleanup']).code, 0);
});
