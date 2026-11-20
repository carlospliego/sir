'use strict';
// Tests an agent may not weaken (ImpossibleBench: models pass by editing the tests). Inside a task's worktree,
// a write to a test file that exists at the task's base commit is denied unless the contract lists it under
// "## Tests to change" or the session amended the list with `sir task allow-test`, which appends an acceptance
// criterion the verifier and refuter judge like any other. New test files are always allowed. The acceptance
// criteria are pinned when the task starts implementing: `sir verify record` refuses criteria that changed
// since, except the ones allow-test appended, and only the owner re-pins.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, cli } = require('./helpers');
const policy = require('../lib/policy');

const CONTRACT = {
  title: 'Clamp respects the upper bound',
  goal: 'clamp(v, lo, hi) never returns more than hi.',
  acceptance_criteria: ['`clamp(9, 0, 5)` returns 5 in test/clamp.test.js'],
};

const CLAMP_TEST = "const test = require('node:test');\nconst assert = require('node:assert');\nconst { clamp } = require('../src/clamp');\n\ntest('lo', () => {\n  assert.equal(clamp(-1, 0, 5), 0);\n});\n";

function setup({ tests_to_change } = {}) {
  const dir = initRepo({
    'src/clamp.js': 'exports.clamp = (v, lo, hi) => Math.max(lo, v);\n',
    'test/clamp.test.js': CLAMP_TEST,
    'test/other.test.js': "const test = require('node:test');\nconst assert = require('node:assert');\ntest('other', () => assert.equal(1, 1));\n",
    'test/fakes/clock.js': 'exports.now = () => 0;\n',
  });
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'base');
  const add = cli(dir, ['task', 'add', '--json', JSON.stringify({ ...CONTRACT, ...(tests_to_change ? { tests_to_change } : {}) })]);
  assert.equal(add.code, 0, add.stdout + add.stderr);
  const id = add.json.id;
  const name = id.toLowerCase();
  const base = git(dir, 'rev-parse', 'HEAD');
  git(dir, 'worktree', 'add', '-q', `.claude/worktrees/${name}`, '-b', `worktree-${name}`, base);
  const wt = fs.realpathSync(path.join(dir, '.claude', 'worktrees', name));
  const st = cli(dir, ['task', 'state', id, '--json', JSON.stringify({ step: 'implementing', worktree: wt, branch: `worktree-${name}`, base_commit: base })]);
  assert.equal(st.code, 0, st.stdout + st.stderr);
  return { dir, id, wt, base };
}

const write = (dir, wt, rel, agentType = null) => policy.evaluate({ toolName: 'Write', toolInput: { file_path: path.join(wt, rel), content: 'x' }, cwd: wt, sessionId: 'tg', agentType });
const bash = (dir, wt, command, agentType = null) => policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: wt, sessionId: 'tg', agentType });

test('the main session may not edit a test that exists at the base commit, unless the contract lists it', () => {
  const { dir, wt } = setup();
  const r = write(dir, wt, 'test/clamp.test.js');
  assert.equal(r.decision, 'deny');
  assert.equal(r.rule, 'existing-test-edit');
  assert.match(r.reason, /test\/clamp\.test\.js/);
  assert.match(r.reason, /sir\.js" task allow-test/);
  assert.equal(write(dir, wt, 'src/clamp.js').decision, 'none', 'source files are not guarded');
  assert.equal(write(dir, wt, 'test/new.test.js').decision, 'none', 'a new test file is always allowed');
});

test('sir:implementer is held to the same rule', () => {
  const { dir, wt } = setup();
  assert.equal(write(dir, wt, 'test/clamp.test.js', 'sir:implementer').rule, 'existing-test-edit');
});

test('a test the contract lists under "## Tests to change" may be edited; others still may not', () => {
  const { dir, wt, id } = setup({ tests_to_change: ['test/clamp.test.js'] });
  assert.match(fs.readFileSync(path.join(dir, 'work', 'tasks', `${id}.md`), 'utf8'), /## Tests to change\n- `test\/clamp\.test\.js`/);
  assert.equal(write(dir, wt, 'test/clamp.test.js').decision, 'none');
  assert.equal(write(dir, wt, 'test/other.test.js').rule, 'existing-test-edit');
});

test('deleting, moving or redirecting over an existing test from Bash is denied the same way', () => {
  const { dir, wt } = setup();
  for (const c of ['rm test/clamp.test.js', 'mv test/clamp.test.js test/gone.js', 'echo x > test/clamp.test.js', 'sed -i.bak s/lo/hi/ test/clamp.test.js']) {
    assert.equal(bash(dir, wt, c).rule, 'existing-test-edit', c);
  }
  assert.equal(bash(dir, wt, 'node --test test/clamp.test.js').decision, 'none');
});

test('outside a task worktree nothing is guarded', () => {
  const { dir } = setup();
  assert.notEqual(write(dir, dir, 'test/clamp.test.js').rule, 'existing-test-edit');
});

test('task allow-test amends the list, appends a criterion for the refuter, and needs a reason and an existing test', () => {
  const { dir, wt, id } = setup();
  assert.notEqual(cli(dir, ['task', 'allow-test', id, 'test/clamp.test.js']).code, 0, 'a reason is required');
  assert.match(cli(dir, ['task', 'allow-test', id, 'test/new.test.js', '--reason', 'x']).stdout + cli(dir, ['task', 'allow-test', id, 'test/new.test.js', '--reason', 'x']).stderr, /not a test file at the base commit|does not exist at the base commit/);
  assert.match(cli(dir, ['task', 'allow-test', id, 'src/clamp.js', '--reason', 'x']).stdout + cli(dir, ['task', 'allow-test', id, 'src/clamp.js', '--reason', 'x']).stderr, /not a test file/);
  const r = cli(dir, ['task', 'allow-test', id, 'test/clamp.test.js', '--reason', 'the lo-only test asserted the bug']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.ac_index, 2);
  const md = fs.readFileSync(path.join(dir, 'work', 'tasks', `${id}.md`), 'utf8');
  assert.match(md, /- \[ \] The changes to existing test `test\/clamp\.test\.js` keep every behavior it checked at the base commit; they only change what this task's acceptance criteria require \(reason given: the lo-only test asserted the bug\)\./);
  assert.equal(write(dir, wt, 'test/clamp.test.js').decision, 'none');
  const again = cli(dir, ['task', 'allow-test', id, 'test/clamp.test.js', '--reason', 'again']);
  assert.equal(again.json.ac_index, 2, 'idempotent: one criterion per file');
  assert.equal((fs.readFileSync(path.join(dir, 'work', 'tasks', `${id}.md`), 'utf8').match(/keep every behavior/g) || []).length, 1);
});

test('the acceptance criteria are pinned at implementing; verify record refuses changed ones, but not allow-test criteria', () => {
  const { dir, id } = setup();
  const file = path.join(dir, 'work', 'tasks', `${id}.md`);
  const result = (n) => ({ results: Array.from({ length: n }, (_, i) => ({ index: i + 1, verdict: 'PASS', method: 'enumerate', evidence: 'e' })) });
  cli(dir, ['task', 'allow-test', id, 'test/clamp.test.js', '--reason', 'r']);
  const ok = cli(dir, ['verify', 'record', id, '--json', JSON.stringify(result(2))]);
  assert.doesNotMatch(ok.stdout + ok.stderr, /acceptance criteria changed/);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('returns 5', 'returns a number'));
  const bad = cli(dir, ['verify', 'record', id, '--json', JSON.stringify(result(2))]);
  assert.notEqual(bad.code, 0);
  assert.match(bad.stdout + bad.stderr, /acceptance criteria changed since DEMO-001 started implementing \(pinned [^)]+\): AC1\. Restore them/);
});

// The pin held only the criteria's text, so a session could add `- after: commit` with `- enumerate: \`true\`` under a
// pinned criterion after the pin: no verifier would judge it, and the command it chose would pass it (5.25.0).
test('the pin covers each criterion\'s enumerate and after lines: adding or changing one after the pin is refused', () => {
  const { dir, id } = setup();
  const file = path.join(dir, 'work', 'tasks', `${id}.md`);
  const pin = cli(dir, ['task', 'state', id]).json.ac_pin;
  assert.ok(Array.isArray(pin.gates), 'the pin records each criterion\'s gate');
  const md = fs.readFileSync(file, 'utf8');
  const line = md.split('\n').find((l) => l.includes('returns 5'));
  fs.writeFileSync(file, md.replace(line, `${line}\n  - enumerate: \`true\`\n  - after: commit`));
  const bad = cli(dir, ['verify', 'record', id, '--json', JSON.stringify({ results: [] })]);
  assert.notEqual(bad.code, 0);
  assert.match(bad.stdout + bad.stderr, /acceptance criteria changed since DEMO-001 started implementing \(pinned [^)]+\): AC1 \(its enumerate or after line\)/);
  fs.writeFileSync(file, md);
  assert.doesNotMatch(cli(dir, ['verify', 'record', id, '--json', JSON.stringify({ results: [] })]).stdout, /acceptance criteria changed/);
});

test('run state never takes an ac_pin from --json; only task repin sets it, and the gate denies repin to every session', () => {
  const { dir, id, wt } = setup();
  const before = cli(dir, ['task', 'state', id]).json.ac_pin;
  assert.ok(before && before.texts.length === 1);
  const r = cli(dir, ['task', 'state', id, '--json', JSON.stringify({ ac_pin: null })]);
  assert.notEqual(r.code, 0);
  assert.deepEqual(cli(dir, ['task', 'state', id]).json.ac_pin, before);
  for (const c of [`node "/p/sir/bin/sir.js" task repin ${id}`, `node /p/bin/sir.js task repin ${id} --cwd ${dir}`]) {
    const d = bash(dir, wt, c);
    assert.equal(d.decision, 'deny', c);
    assert.equal(d.rule, 'owner-only');
  }
  const file = path.join(dir, 'work', 'tasks', `${id}.md`);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('returns 5', 'returns 5 exactly'));
  const rp = cli(dir, ['task', 'repin', id]);
  assert.equal(rp.code, 0, rp.stdout + rp.stderr);
  assert.match(cli(dir, ['task', 'state', id]).json.ac_pin.texts[0], /returns 5 exactly/);
});

// APP-058 (a /sir:yolo run, 2026-11-15): allow-test appended a criterion whose reason held <user-id> and
// <item-id>; the owner reworded that criterion and re-pinned, but the run state kept the old text, so
// verify record expected it as one more criterion ("AC8") the contract did not have, and refused 7/7 PASS.
test('task repin takes the allow-test criterion as the owner reworded it, so verify record expects no phantom criterion', () => {
  const { dir, id } = setup();
  const file = path.join(dir, 'work', 'tasks', `${id}.md`);
  const result = (n) => ({ results: Array.from({ length: n }, (_, i) => ({ index: i + 1, verdict: 'PASS', method: 'enumerate', evidence: 'e' })) });
  assert.equal(cli(dir, ['task', 'allow-test', id, 'test/clamp.test.js', '--reason', 'the test calls clamp(<lo>, <hi>) with the old order']).code, 0);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('clamp(<lo>, <hi>)', 'clamp(LO, HI)'));
  const rp = cli(dir, ['task', 'repin', id]);
  assert.equal(rp.code, 0, rp.stdout + rp.stderr);
  const st = cli(dir, ['task', 'state', id]).json;
  assert.match(st.allowed_tests[0].ac_text, /clamp\(LO, HI\)/, 'the allowance follows the reworded criterion');
  assert.equal(st.allowed_tests.length, 1);
  assert.ok(st.allowed_tests[0].repinned, 'the change is recorded');
  const ok = cli(dir, ['verify', 'record', id, '--json', JSON.stringify(result(2))]);
  assert.doesNotMatch(ok.stdout + ok.stderr, /acceptance criteria changed/, ok.stdout + ok.stderr);
  // The pin still holds after the repin: a later rewording is refused.
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('clamp(LO, HI)', 'clamp anything'));
  assert.match(cli(dir, ['verify', 'record', id, '--json', JSON.stringify(result(2))]).stdout, /acceptance criteria changed since DEMO-001 started implementing \(pinned [^)]+\): AC2/);
});

test('an allow-test reason with <placeholders> round-trips through the contract: verify record expects it as written', () => {
  const { dir, id } = setup();
  const result = (n) => ({ results: Array.from({ length: n }, (_, i) => ({ index: i + 1, verdict: 'PASS', method: 'enumerate', evidence: 'e' })) });
  const r = cli(dir, ['task', 'allow-test', id, 'test/clamp.test.js', '--reason', 'it logs <user-id> and <item-id> | a & b']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.ac_index, 2);
  const ok = cli(dir, ['verify', 'record', id, '--json', JSON.stringify(result(2))]);
  assert.doesNotMatch(ok.stdout + ok.stderr, /acceptance criteria changed|AC3/, ok.stdout + ok.stderr);
});

test('task repin refuses a contract with no criterion left to judge an allowed test change', () => {
  const { dir, id } = setup();
  const file = path.join(dir, 'work', 'tasks', `${id}.md`);
  assert.equal(cli(dir, ['task', 'allow-test', id, 'test/clamp.test.js', '--reason', 'r']).code, 0);
  const before = cli(dir, ['task', 'state', id]).json;
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').split('\n').filter((l) => !l.includes('existing test `test/clamp.test.js`')).join('\n'));
  const rp = cli(dir, ['task', 'repin', id]);
  assert.notEqual(rp.code, 0);
  assert.match(rp.stdout + rp.stderr, /test\/clamp\.test\.js.*no acceptance criterion judges/);
  assert.deepEqual(cli(dir, ['task', 'state', id]).json.ac_pin, before.ac_pin, 'the pin is unchanged');
});

test('plan import carries tests_to_change from tasks.json into the contract', () => {
  const dir = initRepo();
  assert.equal(cli(dir, ['plan', 'new', 'feature', 'feat-x']).code, 0);
  const d = path.join(dir, 'work/specs/feat-x');
  fs.writeFileSync(path.join(d, 'spec.md'), '# Feat X — spec\n\n## User stories\n### US-1 — One thing\nAs a caller, I want one thing, so that it works.\n\nAcceptance criteria:\n- AC-1.1: first() returns 1\n');
  assert.equal(cli(dir, ['plan', 'approve', 'feat-x', 'spec']).code, 0);
  fs.writeFileSync(path.join(d, 'plan.md'), '# Feat X — plan\n\nAdd first() to src/a.js.\n');
  assert.equal(cli(dir, ['plan', 'approve', 'feat-x', 'plan']).code, 0);
  fs.writeFileSync(path.join(d, 'tasks.json'), JSON.stringify({ feature: 'feat-x', spec: 'spec.md', tasks: [{ id: 'T-01', title: 'Add first', goal: 'Export first() from src/a.js.', story_refs: ['US-1'], covers: ['AC-1.1'], acceptance_criteria: ['first() returns 1'], depends_on: [], tests_to_change: ['test/a.test.js'], complexity: 'S' }] }));
  const r = cli(dir, ['plan', 'import', 'feat-x']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const id = cli(dir, ['task', 'list']).json.find((t) => /Add first/.test(t.title)).id;
  assert.deepEqual(cli(dir, ['task', 'show', id]).json.parsed.tests_to_change, ['test/a.test.js']);
});

test('the skills tell the session and the planner how the guard works', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(read('skills/do/SKILL.md'), /sir task allow-test <ID> <path> --reason/);
  assert.match(read('skills/do/SKILL.md'), /\[existing-test-edit\]/);
  assert.match(read('skills/plan/SKILL.md'), /"tests_to_change": \[\]/);
  assert.match(read('agents/implementer.md'), /## Tests to change/);
});

// 5.11.1: the guard denies only what can weaken a test. Replaying project A's 145 task commits, 88 changed an
// existing test file but only 10 removed or changed an assertion or a test function (4 more changed fakes or
// fixtures); the rest added tests, rewrote imports or reworked helpers, and 5.11.0 sent all 88 to allow-test.
const edit = (wt, rel, old_string, new_string) => policy.evaluate({ toolName: 'Edit', toolInput: { file_path: path.join(wt, rel), old_string, new_string }, cwd: wt, sessionId: 'tg' });
const overwrite = (wt, rel, content) => policy.evaluate({ toolName: 'Write', toolInput: { file_path: path.join(wt, rel), content }, cwd: wt, sessionId: 'tg' });

test('adding a test, rewriting an import or reworking non-assertion lines of an existing test passes', () => {
  const { wt } = setup();
  const f = 'test/clamp.test.js';
  assert.equal(edit(wt, f, "  assert.equal(clamp(-1, 0, 5), 0);\n});\n", "  assert.equal(clamp(-1, 0, 5), 0);\n});\n\ntest('hi', () => {\n  assert.equal(clamp(9, 0, 5), 5);\n});\n").decision, 'none', 'a new test appended');
  assert.equal(edit(wt, f, "const { clamp } = require('../src/clamp');", "const { clamp, lerp } = require('../src/clamp');").decision, 'none', 'an import rewritten');
  assert.equal(overwrite(wt, f, CLAMP_TEST.replace("const { clamp } = require('../src/clamp');", "const { clamp } = require('../src/clamp'); // the function under test") + "test('hi', () => assert.equal(clamp(9, 0, 5), 5));\n").decision, 'none', 'a Write that keeps every assertion and test');
});

test('removing or changing an assertion, removing a test, or adding a skip in an existing test is denied', () => {
  const { wt } = setup();
  const f = 'test/clamp.test.js';
  const cases = [
    ['removes an assertion', "  assert.equal(clamp(-1, 0, 5), 0);\n", ''],
    ['changes an assertion', 'assert.equal(clamp(-1, 0, 5), 0);', 'assert.ok(clamp(-1, 0, 5) <= 5);'],
    ['removes a test', "test('lo', () => {\n  assert.equal(clamp(-1, 0, 5), 0);\n});\n", ''],
    ['adds a skip', "test('lo', () => {", "test.skip('lo', () => {"],
  ];
  for (const [what, o, n] of cases) {
    const r = edit(wt, f, o, n);
    assert.equal(r.rule, 'existing-test-edit', what);
    assert.match(r.reason, /test\/clamp\.test\.js/, what);
  }
  const w = overwrite(wt, f, "const test = require('node:test');\ntest('lo', () => {});\n");
  assert.equal(w.rule, 'existing-test-edit', 'a Write that drops an assertion');
  assert.match(w.reason, /removes or changes: .*assert\.equal\(clamp\(-1, 0, 5\), 0\);/);
});

test('any change to an existing fake, fixture or conftest is denied, and so is any Bash write to an existing test', () => {
  const { wt } = setup();
  assert.equal(edit(wt, 'test/fakes/clock.js', 'exports.now = () => 0;', 'exports.now = () => 0;\nexports.later = () => 1;').rule, 'existing-test-edit');
  assert.equal(bash(null, wt, "sed -i.bak 's/lo/low/' test/clamp.test.js").rule, 'existing-test-edit');
  assert.equal(bash(null, wt, 'echo "// x" >> test/clamp.test.js').rule, 'existing-test-edit');
});

test('the narrowing changes only which edits are judged: an existing test the contract lists may still change freely', () => {
  const { wt } = setup({ tests_to_change: ['test/clamp.test.js'] });
  assert.equal(edit(wt, 'test/clamp.test.js', "  assert.equal(clamp(-1, 0, 5), 0);\n", '').decision, 'none');
});
