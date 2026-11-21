'use strict';
// End-to-end, deterministic: one /sir:build from a brief to a green PR, through the real CLI and the real
// hook dispatcher, with a bare origin and the gh stubs. The test plays the model's part with fixed inputs,
// and after each stage asks `sir build status` what comes next: plan → do (×2 tasks) → review → fix → ship
// → ready → done. The PR body must list the assumptions the build recorded.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, hook, tmpdir, logReturns } = require('../helpers');

const GH = path.join(__dirname, '..', 'fixtures', 'gh-stub');
const GH_READY = path.join(__dirname, '..', 'fixtures', 'gh-ready-stub');
const env = () => ({ PATH: `${GH}:${process.env.PATH}` });
const SESSION = 'e2e-build-1';
const SLUG = 'calc';
const BRANCH = `build/${SLUG}`;

const SPEC = `# Calc — spec

## Problem
Callers re-implement subtraction and multiplication because src/math.js only exports add.

## User stories
### US-1 — Subtract and multiply
As a caller, I want subtract(a, b) and multiply(a, b) from src/math.js, so that I stop re-implementing them.

Acceptance criteria:
- AC-1.1: subtract(5, 3) returns 2
- AC-1.2: multiply(4, 3) returns 12
`;
const TASKS = {
  feature: SLUG, spec: 'spec.md', tasks: [
    { id: 'T-01', title: 'Add subtract', goal: 'Export subtract(a, b) from src/math.js.', story_refs: ['US-1'], covers: ['AC-1.1'], acceptance_criteria: ['subtract(5, 3) returns 2'], depends_on: [], complexity: 'S' },
    { id: 'T-02', title: 'Add multiply', goal: 'Export multiply(a, b) from src/math.js.', story_refs: ['US-1'], covers: ['AC-1.2'], acceptance_criteria: ['multiply(4, 3) returns 12'], depends_on: ['T-01'], complexity: 'S' },
  ],
};

function fire(event, dir, extra = {}) {
  const r = hook('sir-hook.js', { hook_event_name: event, session_id: SESSION, cwd: dir, ...extra });
  assert.equal(r.code, 0, `${event} hook exited ${r.code}: ${r.stderr}`);
  return r;
}
const decision = (r) => (r.json && r.json.hookSpecificOutput ? r.json.hookSpecificOutput.permissionDecision : 'none');
const gate = (dir, command) => decision(fire('PreToolUse', dir, { tool_name: 'Bash', tool_input: { command } }));

// JSON goes to the CLI through a file, as the skills pass it.
let inputs = 0;
function input(dir, obj) {
  const d = path.join(dir, '.sir/runs/input');
  fs.mkdirSync(d, { recursive: true });
  const f = path.join(d, `e2e-${++inputs}.json`);
  fs.writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj));
  return f;
}

function next(dir, want, detail) {
  const s = cli(dir, ['build', 'status', SLUG]);
  assert.equal(s.code, 0, s.stdout);
  assert.equal(s.json.next, want, `expected next=${want}: ${JSON.stringify({ next: s.json.next, detail: s.json.detail })}`);
  if (detail !== undefined) {
    if (detail instanceof RegExp) assert.match(String(s.json.detail), detail);
    else assert.equal(s.json.detail, detail);
  }
  return s.json;
}

// /sir:do in build mode for one task: worktree from the build branch HEAD → change → checks → verify →
// receipt → `task commit` → `build integrate` → done.
function doTask(dir, id, files, ac) {
  const head = git(dir, 'rev-parse', 'HEAD');
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), BRANCH);
  const wt = path.join(dir, '.claude', 'worktrees', id.toLowerCase());
  const branch = `worktree-${id.toLowerCase()}`;
  git(dir, 'worktree', 'add', '-q', wt, '-b', branch, head);
  cli(dir, ['task', 'active', id, '--session', SESSION]);
  cli(dir, ['task', 'state', id, '--json', input(dir, { step: 'implementing', worktree: wt, branch, base_commit: head })]);
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(wt, f)), { recursive: true });
    fs.writeFileSync(path.join(wt, f), text);
    fire('PostToolUse', dir, { tool_name: 'Write', tool_input: { file_path: path.join(wt, f) }, tool_response: {} });
  }
  const checks = cli(dir, ['checks', 'run', 'all', '--task', id, '--cwd', wt]);
  assert.equal(checks.code, 0, checks.stdout);
  cli(dir, ['task', 'state', id, '--json', input(dir, { step: 'verifying' })]);
  assert.equal(cli(dir, ['verify', 'plan', id]).code, 0);
  logReturns(dir, id, [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: ac }]);
  const rec = cli(dir, ['verify', 'record', id, '--json', input(dir, { results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: ac }] })]);
  assert.equal(rec.code, 0, rec.stdout);
  const rcpt = cli(dir, ['receipt', 'write', id, '--json', input(dir, {})]);
  assert.equal(rcpt.json.receipt.status, 'verified', rcpt.stdout);
  // Step 8 in build mode: commit in the worktree, keep it, fast-forward the build branch.
  const c = cli(dir, ['task', 'commit', id, '--cwd', wt]);
  assert.equal(c.code, 0, c.stdout);
  assert.equal(c.json.committed, true);
  assert.match(c.json.message, new RegExp(`^${id}: `));
  assert.equal(git(wt, 'log', '-1', '--format=%s'), c.json.message);
  const ig = cli(dir, ['build', 'integrate', SLUG, id]);
  assert.equal(ig.code, 0, ig.stdout);
  assert.equal(git(dir, 'rev-parse', 'HEAD'), c.json.commit, 'the build branch is at the task commit');
  assert.equal(cli(dir, ['task', 'done', id]).code, 0);
  cli(dir, ['task', 'state', id, '--json', input(dir, { step: 'done' })]);
  cli(dir, ['task', 'active', '--clear']);
  return { wt, branch, commit: c.json.commit };
}

test('e2e: /sir:build from a brief to a green PR, with status naming each stage in order', () => {
  // --- a Node repo with an origin, then /sir:init's scaffold ---
  const dir = initRepo({
    'package.json': JSON.stringify({ name: 'e2e-calc', version: '1.0.0', scripts: { test: 'node --test' } }, null, 2) + '\n',
    'CHANGELOG.md': '# Changelog\n\n## [Unreleased]\n\n## [1.0.0] — 2026-01-01\n- first\n',
    'src/math.js': 'exports.add = (a, b) => a + b;\n',
    'test/math.test.js': "const test = require('node:test');\nconst assert = require('node:assert');\nconst { add } = require('../src/math');\ntest('add', () => assert.equal(add(1, 2), 3));\n",
  });
  const remote = path.join(tmpdir(), 'origin.git');
  git(path.dirname(remote), 'init', '-q', '--bare', '-b', 'main', remote);
  git(dir, 'remote', 'add', 'origin', remote);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  fs.writeFileSync(path.join(dir, '.sir/policy.yaml'), 'version: 1\nmode: enforce\n');
  const mainBefore = git(dir, 'rev-parse', 'main');
  fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true });
  fs.writeFileSync(path.join(dir, `work/briefs/${SLUG}.md`), '# Calc\n\nAdd subtract and multiply to src/math.js.\n');
  fire('SessionStart', dir, { source: 'startup' });

  // --- start: the main checkout moves to build/<slug> ---
  const st = cli(dir, ['build', 'start', SLUG, '--brief', `work/briefs/${SLUG}.md`]);
  assert.equal(st.code, 0, st.stdout);
  assert.equal(st.json.resumed, false);
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), BRANCH);
  assert.equal(cli(dir, ['build', 'start', SLUG]).json.resumed, true, 'a second start resumes');
  assert.equal(gate(dir, 'git commit -m "x"'), 'none', 'commits on the build branch are not the default branch');

  // --- plan (build mode: one question round, no gate waits) ---
  next(dir, 'plan', 'spec');
  assert.equal(cli(dir, ['plan', 'new', 'feature', SLUG]).code, 0);
  const specDir = path.join(dir, 'work/specs', SLUG);
  fs.writeFileSync(path.join(specDir, 'spec.md'), SPEC);
  assert.equal(cli(dir, ['plan', 'approve', SLUG, 'spec']).code, 0);
  next(dir, 'plan', 'plan');
  fs.writeFileSync(path.join(specDir, 'plan.md'), '# Calc — implementation plan\n\n## Approach\nAdd both next to add in src/math.js.\n');
  assert.equal(cli(dir, ['plan', 'approve', SLUG, 'plan']).code, 0);
  const a1 = cli(dir, ['build', 'assume', SLUG, '--json', input(dir, { stage: 'plan', question: 'Should multiply accept more than two numbers?', answer: 'No, exactly two', why: 'The brief names multiply(a, b).' })]);
  assert.equal(a1.code, 0, a1.stdout);
  next(dir, 'plan', 'tasks');
  fs.writeFileSync(path.join(specDir, 'tasks.json'), JSON.stringify(TASKS, null, 2));
  assert.equal(cli(dir, ['plan', 'check', SLUG]).code, 0);
  assert.equal(cli(dir, ['plan', 'import', SLUG]).code, 0);

  // --- do ×2, in dependency order ---
  let s = next(dir, 'do', 'DEMO-001');
  assert.deepEqual(s.tasks.map((t) => [t.id, t.integrated]), [['DEMO-001', false], ['DEMO-002', false]]);
  const t1 = doTask(dir, 'DEMO-001', {
    'src/math.js': 'exports.add = (a, b) => a + b;\nexports.subtract = (a, b) => a - b;\n',
    'test/subtract.test.js': "const test = require('node:test');\nconst assert = require('node:assert');\nconst { subtract } = require('../src/math');\ntest('subtract', () => assert.equal(subtract(5, 3), 2));\n",
  }, 'subtract(5, 3) === 2 (src/math.js:2)');
  const a2 = cli(dir, ['build', 'assume', SLUG, '--json', input(dir, { stage: 'do', question: 'Put multiply in its own file?', answer: 'No, in src/math.js', why: 'The spec places it next to add.' })]);
  assert.equal(a2.json.count, 2);
  s = next(dir, 'do', 'DEMO-002');
  const t2 = doTask(dir, 'DEMO-002', {
    'src/math.js': 'exports.add = (a, b) => a + b;\nexports.subtract = (a, b) => a - b;\nexports.multiply = (a, b) => a * b;\n',
    'test/multiply.test.js': "const test = require('node:test');\nconst assert = require('node:assert');\nconst { multiply } = require('../src/math');\ntest('multiply', () => assert.equal(multiply(4, 3), 12));\n",
  }, 'multiply(4, 3) === 12 (src/math.js:3)');
  assert.equal(git(dir, 'rev-parse', `${t2.commit}~1`), t1.commit, 'the second task built on the first');

  // --- review (/sir:review code --yes): init → specialist return → consolidate → validate → report ---
  s = next(dir, 'review');
  assert.deepEqual(s.tasks.map((t) => t.integrated), [true, true]);
  const init = cli(dir, ['review', 'init', 'code', '--lite']);
  assert.equal(init.code, 0, init.stdout);
  const run = init.json.run_id;
  assert.ok(run, init.stdout);
  assert.equal(init.json.scope.only_untracked, false, 'a committed branch is never only untracked');
  assert.ok(init.json.scope.list.includes('src/math.js'));
  const findings = {
    specialist: 'correctness',
    findings: [{ severity: 'medium', confidence: 'likely', category: 'edge-case', root_issue: 'multiply-no-number-check', title: 'multiply accepts non-numbers', file: 'src/math.js', line_range: [3, 3], evidence: 'exports.multiply = (a, b) => a * b;', fix: 'Reject non-number arguments.' }],
    coverage: [{ category: 'edge-case', status: 'checked-issues-found' }],
  };
  for (const sp of init.json.specialists) {
    const ret = sp.id === 'correctness' ? findings : { specialist: sp.id, findings: [], coverage: [] };
    const add = cli(dir, ['review', 'add', 'code', run, '--json', input(dir, ret)]);
    assert.equal(add.code, 0, add.stdout);
  }
  const con = cli(dir, ['review', 'consolidate', 'code', run]);
  assert.equal(con.json.to_validate.length, 1, con.stdout);
  const fid = con.json.to_validate[0].id;
  assert.equal(cli(dir, ['review', 'validate', 'code', run, '--json', input(dir, [{ finding_id: fid, upheld: true, proof: 'multiply("a", 2) returns NaN' }])]).code, 0);
  const rep = cli(dir, ['review', 'report', 'code', run]);
  assert.equal(rep.code, 0, rep.stdout);
  assert.equal(rep.json.upheld, 1);

  // --- fix (/sir:fix --here --min medium): a fix commit on the build branch, then mark fixed ---
  s = next(dir, 'fix', new RegExp(`^${run}: 1 upheld finding\\(s\\) at medium or above$`));
  assert.equal(s.review.run_id, run);
  fs.writeFileSync(path.join(dir, 'src/math.js'), "exports.add = (a, b) => a + b;\nexports.subtract = (a, b) => a - b;\nconst num = (x) => { if (typeof x !== 'number') throw new TypeError('not a number'); return x; };\nexports.multiply = (a, b) => num(a) * num(b);\n");
  git(dir, 'commit', '-q', '-m', `fix ${fid}: multiply rejects non-numbers`, '--', 'src/math.js');
  next(dir, 'fix');
  assert.equal(cli(dir, ['build', 'mark', SLUG, 'fixed', '--json', input(dir, { review_run: run, fixed: [fid], filed: [] })]).code, 0);

  // --- ship (build.version keep → --no-bump): plan → prepare → commit → verify → push → PR → mark shipped ---
  s = next(dir, 'ship');
  assert.equal(cli(dir, ['config', 'get', 'build.version']).json.value, 'keep');
  const sp = cli(dir, ['ship', 'plan', '--no-bump'], undefined, env());
  assert.equal(sp.code, 0, JSON.stringify(sp.json && sp.json.blockers));
  assert.equal(sp.json.branch, BRANCH);
  const prep = cli(dir, ['ship', 'prepare', '--no-bump'], undefined, env());
  assert.equal(prep.code, 0, prep.stdout);
  assert.deepEqual(prep.json.merged, [], 'the task branches are already on the build branch');
  for (const [id, t] of [['DEMO-001', t1], ['DEMO-002', t2]]) assert.ok(prep.json.steps.includes(`${id} already integrated on this branch: ${t.branch} not merged again`), prep.json.steps.join('\n'));
  assert.ok(prep.json.staged.includes(`work/specs/${SLUG}/assumptions.md`));
  const body = fs.readFileSync(path.join(dir, prep.json.pr_body_file), 'utf8');
  assert.match(body, /\n## Assumptions\n/);
  assert.match(body, /Should multiply accept more than two numbers\?/);
  assert.match(body, /Put multiply in its own file\?/);
  assert.match(body, /code review: \*\*Recommendation: FIX-BEFORE-MERGE\*\*/);
  const commit = cli(dir, ['ship', 'commit', '--json', input(dir, { message: prep.json.suggested_message })], undefined, env());
  assert.equal(commit.code, 0, commit.stdout);
  const sv = cli(dir, ['ship', 'verify', '--branch', BRANCH]);
  assert.equal(sv.code, 0, JSON.stringify(sv.json && sv.json.checks.filter((c) => !c.ok)));
  assert.equal(cli(dir, ['ship', 'marker', 'set', '--branch', BRANCH, '--session', SESSION]).code, 0);
  assert.equal(gate(dir, `git push -u origin ${BRANCH}`), 'none', 'the shipped branch pushes without a prompt');
  git(dir, 'push', '-q', '-u', 'origin', BRANCH);
  const bodyFile = path.join(dir, prep.json.pr_body_file);
  const pr = cli(dir, ['ship', 'pr', '--branch', BRANCH, '--base', 'main', '--title', prep.json.pr_title, '--body-file', bodyFile, '--session', SESSION], undefined, env());
  assert.equal(pr.code, 0, pr.stdout);
  const prNumber = Number(/\/pull\/(\d+)$/.exec(pr.json.url)[1]);
  const shipped = cli(dir, ['ship', 'shipped', '--branch', BRANCH, '--pr-url', pr.json.url], undefined, env());
  assert.equal(shipped.code, 0, shipped.stdout);
  cli(dir, ['ship', 'marker', 'clear']);
  assert.equal(cli(dir, ['build', 'mark', SLUG, 'shipped', '--json', input(dir, { pr: prNumber, url: pr.json.url })]).code, 0);

  // --- ready: CI red keeps next=ready; green ends the build ---
  next(dir, 'ready', /no sir ship ready result/);
  const head = git(dir, 'rev-parse', 'HEAD');
  const scenario = (checks) => {
    const f = path.join(tmpdir('gh-scenario-'), 'scenario.json');
    fs.writeFileSync(f, JSON.stringify({ pr: { number: prNumber, url: pr.json.url, state: 'OPEN', headRefOid: head, headRefName: BRANCH, mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', baseRefName: 'main' }, checks }));
    return { PATH: `${GH_READY}:${process.env.PATH}`, GH_READY_SCENARIO: f };
  };
  const red = cli(dir, ['ship', 'ready', '--pr', String(prNumber)], undefined, scenario([{ name: 'test', state: 'FAILURE', bucket: 'fail', link: '' }]));
  assert.equal(red.code, 1, red.stdout);
  next(dir, 'ready', /exited 1/);
  const green = cli(dir, ['ship', 'ready', '--pr', String(prNumber)], undefined, scenario([{ name: 'test', state: 'SUCCESS', bucket: 'pass', link: '' }]));
  assert.equal(green.code, 0, green.stdout);
  s = next(dir, 'done', null);
  assert.equal(s.assumptions.count, 2);
  assert.equal(s.shipped.pr, prNumber);

  // --- what the build left behind ---
  assert.equal(git(dir, 'rev-parse', 'main'), mainBefore, 'main is never committed to');
  assert.equal(git(remote, 'rev-parse', BRANCH), head, 'the PR head is the build branch');
  const log = git(dir, 'log', '--format=%s', `main..${BRANCH}`).split('\n');
  assert.ok(log.includes('DEMO-001: Add subtract') && log.includes('DEMO-002: Add multiply'), log.join('\n'));
  const b = cli(dir, ['build', 'budget', SLUG]);
  assert.equal(b.code, 0, b.stdout);
  assert.ok(b.json.used.tool_calls >= 4, `traced tool calls since start: ${b.stdout}`);
  assert.equal(b.json.exceeded, false);
  // A budget the build has run past stops it at the next status.
  fs.appendFileSync(path.join(dir, '.sir/config.yaml'), 'build:\n  budget:\n    max_tool_calls: 1\n');
  next(dir, 'stopped', /budget exceeded: max_tool_calls/);
  assert.equal(cli(dir, ['ship', 'cleanup']).code, 0);
});
