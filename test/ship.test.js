'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, tmpdir, gitEnv, logReturns } = require('./helpers');
const ship = require('../lib/ship');

const STUB = path.join(__dirname, 'fixtures', 'gh-stub');
const env = () => ({ ...gitEnv(), PATH: `${STUB}:${process.env.PATH}` });

function doneTask(answers) {
  const dir = initRepo({
    'package.json': JSON.stringify({ name: 'x', version: '1.2.0', scripts: { test: 'node --test' } }, null, 2) + '\n',
    'CHANGELOG.md': '# Changelog\n\n## [Unreleased]\n\n### Added\n- something earlier\n\n## [1.2.0] — 2026-01-01\n- old\n',
    'src/math.js': 'exports.add = (a, b) => a + b;\n',
  }, answers);
  // Code is committed by mkRepo; the sir scaffold stays uncommitted on main (as right after /sir:init).
  const remote = path.join(tmpdir(), 'origin.git');
  git(path.dirname(remote), 'init', '-q', '--bare', '-b', 'main', remote);
  git(dir, 'remote', 'add', 'origin', remote);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'Add subtract', goal: 'Export subtract(a, b) from src/math.js.', acceptance_criteria: ['subtract(5, 3) returns 2'] })]);
  const base = git(dir, 'rev-parse', 'HEAD');
  const wt = path.join(dir, '.claude', 'worktrees', 'demo-001');
  git(dir, 'worktree', 'add', '-q', wt, '-b', 'sir/demo-001');
  fs.writeFileSync(path.join(wt, 'src/math.js'), 'exports.add = (a, b) => a + b;\nexports.subtract = (a, b) => a - b;\n');
  cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'done', worktree: wt, branch: 'sir/demo-001', base_commit: base })]);
  const shipped = { results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'node -e check' }] };
  logReturns(dir, 'DEMO-001', shipped.results);
  cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify(shipped)]);
  cli(dir, ['receipt', 'write', 'DEMO-001']);
  cli(dir, ['task', 'done', 'DEMO-001']);
  return { dir, wt, remote };
}

test('bump and version IO', () => {
  assert.equal(ship.bump('1.2.3', 'semver', 'patch'), '1.2.4');
  assert.equal(ship.bump('1.2.3', 'semver', 'minor'), '1.3.0');
  assert.equal(ship.bump('1.2.3', 'semver', 'major'), '2.0.0');
  assert.equal(ship.bump(null, 'semver'), '0.0.1');
  assert.equal(ship.bump('x', 'none'), null);
  assert.match(ship.bump('2000.01.01', 'calver'), /^\d{4}\.\d{2}\.\d{2}$/);
});

test('full ship: plan → prepare → commit → verify → push → PR → shipped; main never committed to', () => {
  const { dir, remote } = doneTask();
  const mainBefore = git(dir, 'rev-parse', 'main');
  const p = cli(dir, ['ship', 'plan'], undefined, env()).json;
  assert.equal(p.ok, true, JSON.stringify(p.blockers));
  assert.equal(p.branch, 'task/demo-001');
  assert.equal(p.versioning.next, '1.2.1');
  assert.equal(p.tasks[0].receipt, 'verified');
  assert.equal(p.tasks[0].worktree_dirty, true);

  const prep = cli(dir, ['ship', 'prepare'], undefined, env());
  assert.equal(prep.code, 0, prep.stdout);
  assert.deepEqual(prep.json.merged, ['sir/demo-001']);
  assert.ok(prep.json.staged.includes('package.json') && prep.json.staged.includes('CHANGELOG.md') && prep.json.staged.includes('.sir/config.yaml'));
  assert.ok(!prep.json.staged.some((f) => f.startsWith('.sir/runs/')), 'machine state never staged');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version, '1.2.1');
  const cl = fs.readFileSync(path.join(dir, 'CHANGELOG.md'), 'utf8');
  assert.match(cl, /## \[Unreleased\]\n\n## \[1\.2\.1\] — \d{4}-\d{2}-\d{2}\n\n### Added\n- something earlier\n\n### Shipped tasks\n- DEMO-001 — Add subtract/);
  assert.match(fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8'), /- \[x\] `DEMO-001` — Add subtract → \[DEMO-001\.md\]\(done\/DEMO-001\.md\)/);
  const body = fs.readFileSync(path.join(dir, prep.json.pr_body_file), 'utf8');
  assert.match(body, /#### Evidence — DEMO-001 \(verified\)/);

  assert.equal(cli(dir, ['ship', 'verify', '--branch', 'task/demo-001']).code, 1, 'uncommitted → verify fails');
  const c = cli(dir, ['ship', 'commit', '--json', JSON.stringify({ message: 'release 1.2.1: DEMO-001 — Add subtract' })], undefined, env());
  assert.equal(c.code, 0, c.stdout);
  const v = cli(dir, ['ship', 'verify', '--branch', 'task/demo-001']);
  assert.equal(v.code, 0, JSON.stringify(v.json.checks.filter((x) => !x.ok)));
  assert.equal(git(dir, 'rev-parse', 'main'), mainBefore, 'main untouched');

  assert.equal(cli(dir, ['ship', 'shipped', '--branch', 'task/demo-001'], undefined, env()).code, 1, 'not pushed yet');
  git(dir, 'push', '-q', '-u', 'origin', 'task/demo-001');
  const url = require('child_process').execFileSync(path.join(STUB, 'gh'), ['pr', 'create', '--base', 'main', '--head', 'task/demo-001', '--title', 't'], { cwd: dir, encoding: 'utf8' }).trim();
  const s = cli(dir, ['ship', 'shipped', '--branch', 'task/demo-001', '--pr-url', url], undefined, env());
  assert.equal(s.code, 0, s.stdout);
  assert.ok(s.json.predicates.every((x) => x.ok));
  assert.equal(git(remote, 'rev-parse', 'task/demo-001'), git(dir, 'rev-parse', 'HEAD'));
  const cu = cli(dir, ['ship', 'cleanup']).json;
  assert.equal(cu.removed.length, 1);
});

// A finished review run on disk: run.json (with the reviewed head when given) and its report.
function reviewRun(dir, profile, id, { head, branch, recommendation }) {
  const d = path.join(dir, '.sir', 'runs', 'review', profile, id);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'run.json'), JSON.stringify({ run_id: id, profile, ...(head ? { head, branch } : {}) }));
  const md = `# Code review — ${id}\n\n**Recommendation: ${recommendation}** · 0 validated finding(s)\n`;
  fs.writeFileSync(path.join(d, 'REVIEW-REPORT.md'), md);
  fs.writeFileSync(path.join(dir, '.sir', 'runs', 'review', profile, 'LATEST-REPORT.md'), md);
}

test('PR body quotes only reviews whose head commit is on the ship branch and not on the default branch', () => {
  const { dir, wt } = doneTask();
  git(wt, 'add', '-A');
  git(wt, 'commit', '-q', '-m', 'subtract');
  const taskHead = git(wt, 'rev-parse', 'HEAD');
  const mainHead = git(dir, 'rev-parse', 'main');
  reviewRun(dir, 'code', '20261101-100000', { head: taskHead, branch: 'sir/demo-001', recommendation: 'OK' });
  // Newer, but of an older PR already on main: never quoted in this PR.
  reviewRun(dir, 'code', '20261102-100000', { head: mainHead, branch: 'main', recommendation: 'FIX-BEFORE-MERGE' });
  reviewRun(dir, 'security', '20261102-110000', { head: mainHead, branch: 'task/older', recommendation: 'BLOCK' });
  // Recorded before runs carried their head: left out.
  reviewRun(dir, 'legacy', '20261102-120000', { recommendation: 'OK (legacy)' });
  const prep = cli(dir, ['ship', 'prepare'], undefined, env());
  assert.equal(prep.code, 0, prep.stdout);
  const body = fs.readFileSync(path.join(dir, prep.json.pr_body_file), 'utf8');
  assert.match(body, /- code review: \*\*Recommendation: OK\*\*/);
  assert.doesNotMatch(body, /FIX-BEFORE-MERGE|BLOCK|security review|legacy/, body);
});

test('--no-bump keeps the version: plan, prepare, plan.json, verify (unchanged checks) and the shipped predicate', () => {
  const { dir } = doneTask();
  const p = cli(dir, ['ship', 'plan', '--no-bump'], undefined, env()).json;
  assert.equal(p.ok, true, JSON.stringify(p.blockers));
  assert.equal(p.versioning.current, '1.2.0');
  assert.equal(p.versioning.next, null);
  assert.equal(p.versioning.keep, true);
  const prep = cli(dir, ['ship', 'prepare', '--no-bump'], undefined, env());
  assert.equal(prep.code, 0, prep.stdout);
  assert.equal(prep.json.version, null);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version, '1.2.0');
  assert.ok(!prep.json.staged.includes('package.json'), 'version files untouched');
  const cl = fs.readFileSync(path.join(dir, 'CHANGELOG.md'), 'utf8');
  assert.match(cl, /## \[Unreleased\]\n\n### Added\n- something earlier\n\n### Shipped tasks\n- DEMO-001 — Add subtract\n\n## \[1\.2\.0\]/);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, '.sir', 'runs', 'ship', 'task__demo-001', 'plan.json'), 'utf8'));
  assert.equal(saved.version, null);
  assert.equal(saved.held_version, '1.2.0');
  cli(dir, ['ship', 'commit', '--json', '{"message": "DEMO-001 — Add subtract"}'], undefined, env());
  const v = cli(dir, ['ship', 'verify', '--branch', 'task/demo-001']).json;
  assert.equal(v.ok, true, JSON.stringify(v.checks.filter((x) => !x.ok)));
  assert.ok(v.checks.some((c) => c.name === 'package.json = 1.2.0 (unchanged)' && c.ok), JSON.stringify(v.checks));
  git(dir, 'push', '-q', '-u', 'origin', 'task/demo-001');
  const url = require('child_process').execFileSync(path.join(STUB, 'gh'), ['pr', 'create', '--base', 'main', '--head', 'task/demo-001', '--title', 't'], { cwd: dir, encoding: 'utf8' }).trim();
  const s = cli(dir, ['ship', 'shipped', '--branch', 'task/demo-001', '--pr-url', url], undefined, env()).json;
  const consistent = s.predicates.find((x) => x.name === 'version strings consistent');
  assert.equal(consistent.ok, true);
  assert.match(consistent.detail, /package\.json = 1\.2\.0 \(unchanged\):true/);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.2.1' }) + '\n');
  git(dir, 'commit', '-qam', 'sneaky bump');
  const drift = cli(dir, ['ship', 'verify', '--branch', 'task/demo-001']).json;
  assert.ok(drift.checks.some((c) => c.name === 'package.json = 1.2.0 (unchanged)' && !c.ok && c.detail === '1.2.1'), JSON.stringify(drift.checks));
});

test('--no-bump with --version is a usage error; the help text lists --no-bump', () => {
  const { dir } = doneTask();
  const r = cli(dir, ['ship', 'prepare', '--no-bump', '--version', '9.0.0'], undefined, env());
  assert.equal(r.code, 2, r.stdout);
  assert.match(r.json.error, /--no-bump/);
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main', 'nothing prepared');
  const help = cli(dir, ['help']).stdout + cli(dir, ['--help']).stdout;
  assert.match(help, /ship plan[^\n]*--no-bump/);
  assert.match(help, /ship prepare[^\n]*--no-bump/);
});

test('version predicate: "versioning off" only for scheme none with no version files', () => {
  const off = doneTask({ prefix: 'DEMO', versioning: { scheme: 'none', files: [], changelog: 'CHANGELOG.md' } });
  cli(off.dir, ['ship', 'prepare'], undefined, env());
  cli(off.dir, ['ship', 'commit', '--json', '{"message": "DEMO-001 — Add subtract"}'], undefined, env());
  let s = cli(off.dir, ['ship', 'shipped', '--branch', 'task/demo-001'], undefined, env()).json;
  let pred = s.predicates.find((x) => x.name === 'version strings consistent');
  assert.equal(pred.ok, true);
  assert.equal(pred.detail, 'versioning off');
  // scheme none but a version file: the file is checked as unchanged, not reported as "versioning off".
  const held = doneTask({ prefix: 'DEMO', versioning: { scheme: 'none', files: ['package.json'], changelog: 'CHANGELOG.md' } });
  cli(held.dir, ['ship', 'prepare'], undefined, env());
  cli(held.dir, ['ship', 'commit', '--json', '{"message": "DEMO-001 — Add subtract"}'], undefined, env());
  s = cli(held.dir, ['ship', 'shipped', '--branch', 'task/demo-001'], undefined, env()).json;
  pred = s.predicates.find((x) => x.name === 'version strings consistent');
  assert.match(pred.detail, /package\.json = 1\.2\.0 \(unchanged\):true/);
});

test('skills/ship/SKILL.md: the plan step offers patch, minor, major or keeping the version, and passes --no-bump', () => {
  const skill = fs.readFileSync(path.join(__dirname, '..', 'skills', 'ship', 'SKILL.md'), 'utf8');
  const step1 = /## Step 1[\s\S]*?(?=\n## )/.exec(skill)[0];
  assert.match(step1, /patch/);
  assert.match(step1, /minor/);
  assert.match(step1, /major/);
  assert.match(step1, /keep the current version/i);
  assert.match(step1, /--no-bump/);
  assert.match(/## Step 2[\s\S]*?(?=\n## )/.exec(skill)[0], /--no-bump/);
  assert.match(skill, /^argument-hint: .*--no-bump/m);
});

test('ship refuses: no origin, default-branch commit, version drift detected', () => {
  const { dir } = doneTask();
  git(dir, 'remote', 'remove', 'origin');
  const p = cli(dir, ['ship', 'plan'], undefined, env()).json;
  assert.equal(p.ok, false);
  assert.ok(p.blockers.some((b) => /origin/.test(b)));
  assert.match(cli(dir, ['ship', 'commit', '--json', '{"message": "should not happen"}']).json.reason, /default branch/);
});

test('verify catches version drift and unmerged worktrees', () => {
  const { dir } = doneTask();
  cli(dir, ['ship', 'prepare'], undefined, env());
  cli(dir, ['ship', 'commit', '--json', '{"message": "release"}'], undefined, env());
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '9.9.9' }) + '\n');
  git(dir, 'commit', '-qam', 'drift');
  const v = cli(dir, ['ship', 'verify', '--branch', 'task/demo-001']).json;
  assert.equal(v.ok, false);
  assert.ok(v.checks.some((c) => c.name === 'package.json = 1.2.1' && !c.ok));
});

test('trace hook records spans and the summary aggregates them', () => {
  const { hook } = require('./helpers');
  const { dir } = doneTask();
  cli(dir, ['task', 'active', 'DEMO-001']);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', '{"step":"implementing"}']);
  const t = path.join(tmpdir(), 't.jsonl');
  fs.writeFileSync(t, [{ message: { id: 'm1', usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100 } } }, { message: { id: 'm1', usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100 } } }, { message: { id: 'm2', usage: { input_tokens: 1, output_tokens: 1 } } }].map((x) => JSON.stringify(x)).join('\n'));
  for (const e of [
    { hook_event_name: 'PostToolUse', tool_name: 'Bash', duration_ms: 40 },
    { hook_event_name: 'PostToolUse', tool_name: 'Edit', duration_ms: 5 },
    { hook_event_name: 'PostToolUseFailure', tool_name: 'Bash' },
    { hook_event_name: 'SubagentStop', agent_type: 'sir:ac-verifier' },
    { hook_event_name: 'Stop', transcript_path: t },
  ]) assert.equal(hook('trace.js', { ...e, cwd: dir, session_id: 'sess' }).code, 0);
  const s = cli(dir, ['trace', 'summary', '--task', 'DEMO-001']).json;
  assert.equal(s.tool_calls, 3);
  assert.equal(s.failures, 1);
  assert.equal(s.subagents, 1);
  assert.equal(s.by_stage.implementing, 3);
  assert.equal(s.tokens_total, 117, 'deduplicated by message id');
  const r = cli(dir, ['receipt', 'write', 'DEMO-001']).json.receipt;
  assert.equal(r.cost.tool_calls, 3);
  assert.deepEqual(r.tools_used, ['Bash', 'Edit']);
});
