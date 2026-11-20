'use strict';
// Parallel tasks in /sir:build (GAPS.md G11, work/briefs/parallel-build.md): build.parallel, batch selection in
// `sir build status`, cherry-pick integration with requeue, the implementer agent and its confinement, and the
// budget counting subagent transcripts.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, tmpdir, logReturns } = require('./helpers');

const SPEC = `# Par — spec

## User stories
### US-1 — Four things
As a caller, I want four things, so that all work.

Acceptance criteria:
- AC-1.1: a() returns 1
- AC-1.2: b() returns 2
- AC-1.3: c() returns 3
- AC-1.4: d() returns 4
`;
const T = (id, title, inputs, depends_on = []) => ({ id, title, goal: `${title} to the module.`, story_refs: ['US-1'], covers: [`AC-1.${id.slice(-1)}`], acceptance_criteria: [`${title} works: returns ${id.slice(-1)}`], depends_on, complexity: 'S', inputs });
const TASKS = {
  feature: 'par', spec: 'spec.md', tasks: [
    T('T-01', 'Add a', '`src/a.js`'),
    T('T-02', 'Add b', '`src/b.js`'),
    T('T-03', 'Add c', 'Edit `src/a.js` next to a()'),
    T('T-04', 'Add d', '`src/d.js`', ['T-01', 'T-02']),
  ],
};

function jsonFile(obj) {
  const f = path.join(tmpdir('par-input-'), 'in.json');
  fs.writeFileSync(f, JSON.stringify(obj));
  return f;
}

function setup({ parallel = null, checks = null } = {}) {
  const dir = initRepo({ 'src/a.js': 'exports.a = 1;\n', 'src/b.js': 'exports.b = 2;\n' });
  const cfg = path.join(dir, '.sir/config.yaml');
  let extra = '';
  if (parallel !== null) extra += `build:\n  parallel: ${parallel}\n`;
  if (checks) fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace('  test: null\n', `  test: ${JSON.stringify(checks.test)}\n`));
  if (extra || checks) { fs.appendFileSync(cfg, extra); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'config'); }
  fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work/briefs/par.md'), '# Par\n');
  assert.equal(cli(dir, ['build', 'start', 'par', '--brief', 'work/briefs/par.md']).code, 0);
  assert.equal(cli(dir, ['plan', 'new', 'feature', 'par']).code, 0);
  const d = path.join(dir, 'work/specs/par');
  fs.writeFileSync(path.join(d, 'spec.md'), SPEC);
  assert.equal(cli(dir, ['plan', 'approve', 'par', 'spec']).code, 0);
  fs.writeFileSync(path.join(d, 'plan.md'), '# Par — plan\n\nFour functions.\n');
  assert.equal(cli(dir, ['plan', 'approve', 'par', 'plan']).code, 0);
  fs.writeFileSync(path.join(d, 'tasks.json'), JSON.stringify(TASKS, null, 2));
  const imp = cli(dir, ['plan', 'import', 'par']);
  assert.equal(imp.code, 0, imp.stdout);
  return dir;
}

const status = (dir) => cli(dir, ['build', 'status', 'par']).json;
const readState = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.sir/runs/build/par/state.json'), 'utf8'));
const ids = (s) => (s.batch || []).map((t) => t.id);

// A task commit on its own worktree branch cut from `from`, recorded the way `sir task commit` does.
function taskCommit(dir, id, files, { from = 'build/par' } = {}) {
  const wt = path.join(dir, '.claude/worktrees', id.toLowerCase());
  git(dir, 'worktree', 'add', '-q', wt, '-b', `worktree-${id.toLowerCase()}`, from);
  for (const [f, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(wt, f)), { recursive: true });
    fs.writeFileSync(path.join(wt, f), content);
    git(wt, 'add', f);
  }
  git(wt, 'commit', '-q', '-m', `${id}: change`);
  const sha = git(wt, 'rev-parse', 'HEAD');
  cli(dir, ['task', 'state', id, '--json', jsonFile({ step: 'done', worktree: wt, branch: `worktree-${id.toLowerCase()}`, commit: sha, base_commit: git(dir, 'rev-parse', from) })]);
  return { wt, sha };
}

// ------------------------------------------------------------------ config

test('config: build.parallel defaults to 3 (sir still runs together only tasks it found independent) and accepts 1 to 4', () => {
  const dir = initRepo({});
  assert.equal(cli(dir, ['config', 'get', 'build.parallel']).json.value, 3);
  const cfg = path.join(dir, '.sir/config.yaml');
  const base = fs.readFileSync(cfg, 'utf8');
  for (const ok of [1, 4]) { fs.writeFileSync(cfg, `${base}build:\n  parallel: ${ok}\n`); assert.equal(cli(dir, ['config', 'validate']).code, 0, String(ok)); }
  for (const bad of ['0', '5', 'two', '1.5']) { fs.writeFileSync(cfg, `${base}build:\n  parallel: ${bad}\n`); assert.notEqual(cli(dir, ['config', 'validate']).code, 0, bad); }
});

// ------------------------------------------------------------------ batch selection

test('batch: build.parallel 1 gives exactly today\'s order, one task at a time', () => {
  const dir = setup({ parallel: 1 });
  const s = status(dir);
  assert.equal(s.next, 'do');
  assert.equal(s.parallel, 1);
  assert.deepEqual(ids(s), [s.detail]);
  assert.equal(s.detail, s.tasks[0].id, 'the first task in dependency order');
});

test('batch: only ready tasks, never two that touch the same file, at most build.parallel', () => {
  const dir = setup({ parallel: 3 });
  const s = status(dir);
  const [a, b, c, d] = s.tasks.map((t) => t.id);
  assert.deepEqual(ids(s), [a, b], 'c shares src/a.js with a; d waits on a and b');
  assert.equal(s.detail, a, 'detail is the first of the batch');
  assert.deepEqual(s.batch[0].files, ['src/a.js'], 'files come from the contract Inputs, without the spec and plan under work/');
  // The survey's files join the contract's: b's survey names src/a.js too, so it now waits.
  cli(dir, ['task', 'state', b, '--json', jsonFile({ files: ['src/b.js', 'src/a.js'] })]);
  assert.deepEqual(ids(status(dir)), [a]);
  cli(dir, ['task', 'state', b, '--json', jsonFile({ files: ['src/b.js'] })]);
  // Once a and b are integrated, c and d run together.
  for (const [id, f] of [[a, 'src/a.js'], [b, 'src/b.js']]) {
    taskCommit(dir, id, { [f]: `// ${id}\n` });
    assert.equal(cli(dir, ['build', 'integrate', 'par', id]).code, 0);
  }
  assert.deepEqual(ids(status(dir)), [c, d]);
});

test('selectBatch: the cap, dependencies, directory overlap, unknown files, and a requeued task alone', () => {
  const { selectBatch } = require('../lib/build');
  const t = (id, files, depends_on = []) => ({ id, files, depends_on, integrated: false });
  const five = ['a', 'b', 'c', 'd', 'e'].map((x) => t(x, [`src/${x}.js`]));
  assert.deepEqual(selectBatch(five, { parallel: 4 }).map((x) => x.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(selectBatch(five, { parallel: 1 }).map((x) => x.id), ['a']);
  assert.deepEqual(selectBatch([t('a', ['src/lib/']), t('b', ['src/lib/x.js']), t('c', ['src/libx.js'])], { parallel: 4 }).map((x) => x.id), ['a', 'c'], 'a directory overlaps the files under it, not a sibling with the same prefix');
  assert.deepEqual(selectBatch([t('a', []), t('b', [])], { parallel: 4 }).map((x) => x.id), ['a', 'b'], 'no known files yet: proposed, their surveys will say');
  assert.deepEqual(selectBatch([t('a', []), t('b', [])], { parallel: 4, final: true }).map((x) => x.id), ['a'], 'after the surveys, still none: nothing says it is independent, so it runs alone');
  assert.deepEqual(selectBatch([t('a', ['x']), t('b', ['y'], ['a'])], { parallel: 4 }).map((x) => x.id), ['a'], 'a dependent waits');
  assert.deepEqual(selectBatch([t('a', ['x']), t('b', ['y'])], { parallel: 4, requeue: { b: 1 } }).map((x) => x.id), ['b'], 'a requeued task runs alone, first');
  assert.deepEqual(selectBatch([], { parallel: 4 }), []);
});

// ------------------------------------------------------------------ integration

test('integrate: a commit that cannot fast-forward is cherry-picked, then the checks run on the build branch', () => {
  const dir = setup({ parallel: 2, checks: { test: 'test -f src/a.js && test -f src/b.js' } });
  const [a, b] = status(dir).tasks.map((t) => t.id);
  taskCommit(dir, a, { 'src/a.js': 'exports.a = 10;\n' });
  const tb = taskCommit(dir, b, { 'src/b.js': 'exports.b = 20;\n' });
  assert.equal(cli(dir, ['build', 'integrate', 'par', a]).json.mode, 'fast-forward');
  const r = cli(dir, ['build', 'integrate', 'par', b]);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.mode, 'cherry-pick');
  assert.notEqual(r.json.head, tb.sha);
  assert.equal(git(dir, 'log', '-1', '--format=%s'), `${b}: change`, 'the task message is kept');
  assert.equal(git(dir, 'rev-list', '--merges', '--count', 'HEAD'), '0', 'never a merge commit');
  assert.equal(fs.readFileSync(path.join(dir, 'src/a.js'), 'utf8'), 'exports.a = 10;\n');
  assert.equal(r.json.reverify, true, 'a pick waits for its criteria to pass again on the build branch');
  assert.ok(!status(dir).tasks.find((t) => t.id === b).integrated);
  logReturns(dir, b, [{ index: 1, verdict: 'PASS', refuter: 'confirmed', method: 'verifier+refuter', evidence: 'cited' }]);
  assert.equal(cli(dir, ['verify', 'record', b, '--from-log']).code, 0);
  assert.equal(cli(dir, ['build', 'reverify', 'par', b]).code, 0);
  const s = status(dir);
  assert.ok(s.tasks.find((t) => t.id === b).integrated, 'then it counts as integrated');
  assert.deepEqual(readState(dir).integrated, [a, b]);
  assert.equal(cli(dir, ['build', 'integrate', 'par', b]).json.already, true, 'idempotent after a pick');
});

test('integrate: a conflicting pick is aborted and requeued; the task then runs alone; a second failure stops the build', () => {
  const dir = setup({ parallel: 2 });
  const [a, b] = status(dir).tasks.map((t) => t.id);
  taskCommit(dir, a, { 'src/a.js': 'exports.a = 10;\n' });
  const tb = taskCommit(dir, b, { 'src/a.js': 'exports.a = 99;\n' });
  assert.equal(cli(dir, ['build', 'integrate', 'par', a]).code, 0);
  const head = git(dir, 'rev-parse', 'HEAD');
  const r = cli(dir, ['build', 'integrate', 'par', b]);
  assert.equal(r.code, 1);
  assert.equal(r.json.requeued, true);
  assert.match(r.json.reason, /conflict/i);
  assert.equal(git(dir, 'rev-parse', 'HEAD'), head, 'the branch is restored');
  assert.ok(!fs.existsSync(path.join(dir, '.git/CHERRY_PICK_HEAD')), 'no pick left in progress');
  assert.equal(git(dir, 'diff', '--name-only', 'HEAD', '--', 'src'), '', 'no half-applied change');
  assert.ok(!fs.existsSync(tb.wt), 'the old worktree is removed so the rerun starts from the new tip');
  assert.match(git(dir, 'branch', '--list', `worktree-${b.toLowerCase()}-*`), /requeue-1/, 'its commit is kept on a renamed branch');
  const rs = cli(dir, ['task', 'state', b]).json;
  assert.equal(rs.commit, null);
  assert.equal(rs.worktree, null);
  const s = status(dir);
  assert.equal(s.next, 'do');
  assert.equal(s.detail, b, 'the requeued task comes first');
  assert.deepEqual(ids(s), [b], 'and runs alone');
  // Its rerun conflicts again (simulated): the build stops with the reason.
  taskCommit(dir, b, { 'src/a.js': 'exports.a = 98;\n' }, { from: tb.sha });
  const again = cli(dir, ['build', 'integrate', 'par', b]);
  assert.equal(again.code, 1);
  assert.equal(again.json.requeued, false);
  const st = status(dir);
  assert.equal(st.next, 'stopped');
  assert.match(st.detail, new RegExp(`${b}.*twice`));
});

test('integrate: checks failing after a pick restore the branch and requeue the task', () => {
  const dir = setup({ parallel: 2, checks: { test: 'test ! -f src/bad.js' } });
  const [a, b] = status(dir).tasks.map((t) => t.id);
  taskCommit(dir, a, { 'src/a.js': 'exports.a = 10;\n' });
  taskCommit(dir, b, { 'src/bad.js': 'x\n' });
  assert.equal(cli(dir, ['build', 'integrate', 'par', a]).code, 0);
  const head = git(dir, 'rev-parse', 'HEAD');
  const r = cli(dir, ['build', 'integrate', 'par', b]);
  assert.equal(r.code, 1);
  assert.equal(r.json.requeued, true);
  assert.match(r.json.reason, /checks failed.*test/);
  assert.equal(git(dir, 'rev-parse', 'HEAD'), head);
  assert.ok(!fs.existsSync(path.join(dir, 'src/bad.js')));
});

test('integrate: sir state in the main checkout survives a requeue', () => {
  const dir = setup({ parallel: 2 });
  const [a, b] = status(dir).tasks.map((t) => t.id);
  taskCommit(dir, a, { 'src/a.js': 'exports.a = 10;\n' });
  taskCommit(dir, b, { 'src/a.js': 'exports.a = 99;\n' });
  cli(dir, ['task', 'done', a]);
  cli(dir, ['task', 'done', b]);
  const todoBefore = fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8');
  assert.equal(cli(dir, ['build', 'integrate', 'par', a]).code, 0);
  assert.equal(cli(dir, ['build', 'integrate', 'par', b]).json.requeued, true);
  const todo = fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8');
  assert.match(todo, new RegExp(`\\[ \\][^\\n]*${b}`), 'the requeued task is reopened');
  assert.match(todo, new RegExp(`\\[x\\][^\\n]*${a}`), 'other edits to the todo stay');
  assert.notEqual(todo, todoBefore);
});

// ------------------------------------------------------------------ the implementer agent

test('the implementer agent is back: tools, return schema, model routing, return validation', () => {
  const root = path.join(__dirname, '..');
  const md = fs.readFileSync(path.join(root, 'agents/implementer.md'), 'utf8');
  assert.match(md, /^tools: Read, Grep, Glob, Bash, Edit, Write$/m);
  assert.doesNotMatch(md, /^isolation:/m, 'the orchestrator creates the worktree at the build-branch tip');
  assert.match(md, /absolute path/i);
  // A live run wrote files with `cd $W; printf … > src/x.js`: the gate cannot resolve the target and denies it.
  assert.match(md, /with the Write and Edit tools/);
  assert.match(md, /never put a path in a shell variable/i);
  const models = require('../lib/models');
  assert.equal(models.route({ models: { implement: 'opus', check: 'sonnet' } }).agents['sir:implementer'], 'opus');
  const ok = { id: 'P-001', status: 'implemented', files_changed: ['src/a.js'], summary: 'did it', blocked_reason: null, decisions: [] };
  const dir = initRepo({});
  assert.equal(cli(dir, ['return', 'check', 'implementer', '--json', JSON.stringify(ok)]).code, 0);
  assert.notEqual(cli(dir, ['return', 'check', 'implementer', '--json', JSON.stringify({ ...ok, status: 'done' })]).code, 0);
});

test('the gate confines the implementer to a task worktree and denies commits, pushes, stashes and sir state', () => {
  const policy = require('../lib/policy');
  const dir = initRepo({ 'src/a.js': '' });
  const wt = path.join(dir, '.claude/worktrees/p-001');
  git(dir, 'worktree', 'add', '-q', wt, '-b', 'worktree-p-001');
  const ev = (toolName, toolInput) => policy.evaluate({ toolName, toolInput, cwd: dir, sessionId: 's', agentType: 'sir:implementer' }).decision;
  assert.equal(ev('Write', { file_path: path.join(wt, 'src/a.js'), content: 'x' }), 'none', 'its worktree');
  assert.equal(ev('Edit', { file_path: path.join(wt, 'src/a.js'), old_string: 'a', new_string: 'b' }), 'none');
  assert.equal(ev('Write', { file_path: path.join(dir, 'src/a.js'), content: 'x' }), 'deny', 'the main checkout');
  assert.equal(ev('Write', { file_path: path.join(wt, '.sir/runs/x.json'), content: 'x' }), 'deny', 'sir state in the worktree');
  assert.equal(ev('Write', { file_path: path.join(wt, 'work/todo.md'), content: 'x' }), 'deny', 'the work dir in the worktree');
  assert.equal(ev('Write', { file_path: path.join(dir, '.claude/worktrees/x.js'), content: 'x' }), 'deny', 'the worktrees folder itself');
  for (const c of ['commit -m x', 'push', 'stash', 'add -A']) assert.equal(ev('Bash', { command: `git -C ${wt} ${c}` }), 'deny', `git ${c}`);
  assert.equal(ev('Bash', { command: `cd ${wt} && npm test > /tmp/sir-impl-out.txt` }), 'none', 'scratch output in the OS temp dir');
  assert.equal(ev('Bash', { command: `git -C ${wt} diff` }), 'none', 'reads are fine');
});

// ------------------------------------------------------------------ budget

test('budget: subagent transcripts are counted, the last total per agent', () => {
  const dir = setup();
  const started = readState(dir).started;
  const at = (s) => new Date(Date.parse(started) + s * 1000).toISOString();
  const rows = [
    { ts: at(1), session: 's1', event: 'subagent_stop', agent_id: 'ag1', tokens: { total: 300 } },
    { ts: at(2), session: 's1', event: 'subagent_stop', agent_id: 'ag2', tokens: { total: 400 } },
    { ts: at(3), session: 's1', event: 'subagent_stop', agent_id: 'ag1', tokens: { total: 350 } },
    { ts: at(4), session: 's1', event: 'stop', tokens: { total: 1000 } },
  ];
  fs.writeFileSync(path.join(dir, '.sir/runs/traces.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const b = cli(dir, ['build', 'budget', 'par']).json;
  assert.equal(b.used.tokens, 1750);
  assert.equal(b.used.subagent_tokens, 750);
});

test('trace: a SubagentStop row carries the subagent transcript\'s tokens', () => {
  const trace = require('../lib/trace');
  const dir = initRepo({});
  const tr = path.join(tmpdir('par-tr-'), 'agent.jsonl');
  fs.writeFileSync(tr, [
    { message: { id: 'm1', usage: { input_tokens: 10, output_tokens: 5 } } },
    { message: { id: 'm1', usage: { input_tokens: 10, output_tokens: 5 } } },
    { message: { id: 'm2', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 3 } } },
  ].map((r) => JSON.stringify(r)).join('\n'));
  const rec = trace.span({ cwd: dir, session_id: 's', hook_event_name: 'SubagentStop', agent_id: 'ag', agent_type: 'sir:implementer', agent_transcript_path: tr });
  assert.equal(rec.tokens.total, 20);
});

// ------------------------------------------------------------------ the skills

test('/sir:do build mode has the batch steps; /sir:build hands it the batch', () => {
  const root = path.join(__dirname, '..');
  const doSkill = fs.readFileSync(path.join(root, 'skills/do/SKILL.md'), 'utf8');
  const batch = doSkill.slice(doSkill.indexOf('### A batch'));
  assert.ok(doSkill.includes('### A batch'), 'a batch section in build mode');
  for (const re of [/sir task claim/, /sir:surveyor[^\n]*one message/i, /git worktree add[^\n]*build-branch tip|tip of `build\/<slug>`/i, /sir:implementer[^\n]*one message/i,
    /sir checks run all --task <ID> --cwd <worktree>/, /verifiers[^\n]*one message[^\n]*refuters|refuters[^\n]*one message/i, /repair_cap/, /sir task commit/, /sir build integrate/, /dependency order/i, /requeued/,
    /sir build batch-check <slug>/, /sir task release <ID>/, /reverify: true/, /cwd` = the main checkout/, /sir build reverify <slug> <ID>/]) {
    assert.match(batch, re, String(re));
  }
  const buildSkill = fs.readFileSync(path.join(root, 'skills/build/SKILL.md'), 'utf8');
  assert.match(buildSkill, /`batch`/);
  assert.match(buildSkill, /`reverify`/);
  assert.doesNotMatch(buildSkill, /subagents not counted/);
});

// ------------------------------------------------------------------ re-verification after a pick

// A cherry-picked task's criteria were verified in a worktree without its batch-mates' changes. Sequential tasks
// are verified on top of the ones before them, so a pick is integrated only after its criteria pass again on the
// build branch: the same floor as a sequential build.
function pickedPair(opts = {}) {
  const dir = setup({ parallel: 2, ...opts });
  const [a, b] = status(dir).tasks.map((t) => t.id);
  taskCommit(dir, a, { 'src/a.js': 'exports.a = 10;\n' });
  taskCommit(dir, b, { 'src/b.js': 'exports.b = 20;\n' });
  assert.equal(cli(dir, ['build', 'integrate', 'par', a]).json.mode, 'fast-forward');
  return { dir, a, b };
}
const recordFromLog = (dir, id, verdict) => {
  logReturns(dir, id, [{ index: 1, verdict, refuter: verdict === 'PASS' ? 'confirmed' : null, method: 'verifier+refuter', evidence: 'cited' }]);
  return cli(dir, ['verify', 'record', id, '--from-log']);
};

test('reverify: a cherry-picked task is not integrated until its criteria pass again on the build branch', () => {
  const { dir, a, b } = pickedPair();
  const prev = git(dir, 'rev-parse', 'HEAD');
  const r = cli(dir, ['build', 'integrate', 'par', b]);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.mode, 'cherry-pick');
  assert.equal(r.json.reverify, true);
  let s = status(dir);
  assert.equal(s.next, 'do');
  assert.equal(s.detail, b);
  assert.deepEqual(ids(s), [b], 'nothing else runs while a pick waits for its criteria');
  assert.equal(s.reverify.id, b);
  assert.equal(s.reverify.cwd, fs.realpathSync(dir), 'verified in the main checkout, on the build branch');
  assert.ok(!s.tasks.find((t) => t.id === b).integrated);
  assert.deepEqual(readState(dir).integrated, [a]);
  assert.equal(cli(dir, ['build', 'integrate', 'par', b]).json.reverify, true, 'integrating it again only says it waits');
  assert.equal(git(dir, 'rev-list', '--count', `${prev}..HEAD`), '1', 'and does not pick it twice');
  const early = cli(dir, ['build', 'reverify', 'par', b]);
  assert.equal(early.code, 1);
  assert.match(early.json.reason, /verif/i);
  assert.equal(recordFromLog(dir, b, 'PASS').code, 0);
  const ok = cli(dir, ['build', 'reverify', 'par', b]);
  assert.equal(ok.code, 0, ok.stdout);
  s = status(dir);
  assert.ok(s.tasks.find((t) => t.id === b).integrated);
  assert.deepEqual(readState(dir).integrated, [a, b]);
  assert.equal(s.reverify, null);
  const { parallelLines } = require('../lib/build');
  assert.deepEqual(parallelLines(readState(dir)), [`- Cherry-picked, then every criterion verified again on the build branch: ${b}`], 'the PR body says so');
  assert.deepEqual(parallelLines({ requeue: { X: 1, Y: 2 } }), ['- Requeued and run again alone: X, Y (×2)']);
  assert.deepEqual(parallelLines({}), []);
  assert.match(fs.readFileSync(path.join(__dirname, '../lib/ship.js'), 'utf8'), /build\.parallelLines\(b\)/);
});

test('reverify: verdicts recorded before the pick do not count', () => {
  const { dir, b } = pickedPair();
  assert.equal(recordFromLog(dir, b, 'PASS').code, 0, 'verified in its worktree, as every task is');
  assert.equal(cli(dir, ['build', 'integrate', 'par', b]).json.reverify, true);
  const r = cli(dir, ['build', 'reverify', 'par', b]);
  assert.equal(r.code, 1);
  assert.match(r.json.reason, /AC1/);
});

// A criterion checked after the commit (`- after: commit`) runs on the build branch too, which is a committed tree;
// an enumerate gate's verdict is read from `verdict` (5.25.0: reverify read a field enumerate never returns, so
// every gate counted as failing).
function withAfterCommit(dir, id, command, { after = true } = {}) {
  const f = path.join(dir, 'work/tasks', `${id}.md`);
  const md = fs.readFileSync(f, 'utf8').replace(/(\n- \[ \] [^\n]*\n)/, `$1- [ ] The build branch commit passes \`${command}\`\n  - enumerate: \`${command}\`\n${after ? '  - after: commit\n' : ''}`);
  fs.writeFileSync(f, md);
}

test('reverify: an after-commit criterion runs on the build branch and passes, then the task integrates', () => {
  const { dir, a, b } = pickedPair();
  withAfterCommit(dir, b, 'git cat-file -e HEAD:src/b.js');
  assert.equal(cli(dir, ['build', 'integrate', 'par', b]).json.reverify, true);
  assert.equal(recordFromLog(dir, b, 'PASS').code, 0, 'the agent-judged AC1 only');
  const r = cli(dir, ['build', 'reverify', 'par', b]);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.integrated, true);
  assert.deepEqual(readState(dir).integrated, [a, b]);
  const acs = JSON.parse(fs.readFileSync(path.join(dir, 'work/tasks', `${b}.acs.json`), 'utf8'));
  assert.deepEqual(acs.runs.at(-1).results.map((x) => [x.index, x.verdict, x.method]), [[1, 'PASS', 'verifier+refuter'], [2, 'PASS', 'enumerate']]);
});

test('reverify: a passing enumerate gate counts as a pass on the build branch', () => {
  const { dir, a, b } = pickedPair();
  withAfterCommit(dir, b, 'test -f src/b.js', { after: false });
  assert.equal(cli(dir, ['build', 'integrate', 'par', b]).json.reverify, true);
  logReturns(dir, b, [{ index: 1, verdict: 'PASS', refuter: 'confirmed', method: 'verifier+refuter', evidence: 'cited' }]);
  const rec = cli(dir, ['verify', 'record', b, '--from-log', '--json', jsonFile({ results: [{ index: 2, verdict: 'PASS', method: 'enumerate', evidence: 'exit 0' }] })]);
  assert.equal(rec.code, 0, rec.stdout + rec.stderr);
  const r = cli(dir, ['build', 'reverify', 'par', b]);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(readState(dir).integrated, [a, b]);
});

test('reverify: a failing after-commit criterion undoes the pick and requeues the task', () => {
  const { dir, b } = pickedPair();
  const prev = git(dir, 'rev-parse', 'HEAD');
  withAfterCommit(dir, b, 'git ls-tree --name-only HEAD src/nope.js | grep -q .');
  assert.equal(cli(dir, ['build', 'integrate', 'par', b]).json.reverify, true);
  assert.equal(recordFromLog(dir, b, 'PASS').code, 0);
  const r = cli(dir, ['build', 'reverify', 'par', b]);
  assert.equal(r.code, 1);
  assert.equal(r.json.requeued, true);
  assert.match(r.json.reason, /AC2 \(after-commit criterion: FAIL\)/);
  assert.equal(git(dir, 'rev-parse', 'HEAD'), prev);
});

test('reverify: a criterion failing on the build branch restores the branch and requeues the task', () => {
  const { dir, b } = pickedPair();
  const prev = git(dir, 'rev-parse', 'HEAD');
  assert.equal(cli(dir, ['build', 'integrate', 'par', b]).json.reverify, true);
  assert.equal(recordFromLog(dir, b, 'FAIL').code, 3);
  const r = cli(dir, ['build', 'reverify', 'par', b]);
  assert.equal(r.code, 1);
  assert.equal(r.json.requeued, true);
  assert.match(r.json.reason, /AC1/);
  assert.equal(git(dir, 'rev-parse', 'HEAD'), prev, 'the pick is undone');
  const s = status(dir);
  assert.equal(s.reverify, null);
  assert.deepEqual(ids(s), [b], 'it runs again alone from the tip');
});

test('reverify: the branch moved under a waiting pick is refused, not trusted', () => {
  const { dir, b } = pickedPair();
  assert.equal(cli(dir, ['build', 'integrate', 'par', b]).json.reverify, true);
  fs.writeFileSync(path.join(dir, 'src/x.js'), 'x\n');
  git(dir, 'add', 'src/x.js');
  git(dir, 'commit', '-q', '-m', 'someone else');
  assert.equal(recordFromLog(dir, b, 'PASS').code, 0);
  const r = cli(dir, ['build', 'reverify', 'par', b]);
  assert.equal(r.code, 1);
  assert.match(r.json.reason, /moved/);
});

// ------------------------------------------------------------------ safer selection

test('selectBatch: a task with no known files runs alone; hot files and parallel-unsafe checks serialize', () => {
  const { selectBatch } = require('../lib/build');
  const t = (id, files, depends_on = []) => ({ id, files, depends_on, integrated: false });
  const pick = (ts, o) => selectBatch(ts, { parallel: 4, final: true, ...o }).map((x) => x.id);
  assert.deepEqual(pick([t('a', []), t('b', ['x'])]), ['a'], 'unknown files after the surveys: alone');
  assert.deepEqual(pick([t('a', ['x']), t('b', []), t('c', ['y'])]), ['a', 'c'], 'and never joins a batch');
  assert.deepEqual(pick([t('a', []), t('b', ['x'])], { final: false, hot: ['CHANGELOG.md'] }), ['a', 'b'], 'before the surveys an unknown task is only proposed');
  assert.deepEqual(pick([t('a', ['x']), t('b', ['y'])], { hot: ['CHANGELOG.md'] }), ['a'], 'a file most task commits touch is shared by all');
  assert.deepEqual(pick([t('a', ['x']), t('b', ['y'])], { unsafe: { check: 'test' } }), ['a'], 'checks that fail when run alongside others');
  assert.deepEqual(selectBatch([t('a', []), t('b', [])], { parallel: 1 }).map((x) => x.id), ['a'], 'parallel 1 is unchanged');
  const why = [];
  selectBatch([t('a', ['x']), t('b', []), t('c', ['y'])], { parallel: 4, final: true, hot: ['CHANGELOG.md'] }, why);
  assert.ok(why.some((w) => /CHANGELOG\.md/.test(w)) && why.some((w) => /b/.test(w)), why.join('; '));
});

test('hotFiles: files at least half of the recent tasks change (receipts, else commits), once there are enough', () => {
  const { hotFiles } = require('../lib/build');
  const work = require('../lib/work');
  const dir = initRepo({ 'CHANGELOG.md': '' });
  const ctx = work.context(dir);
  const receipt = (i, files) => {
    fs.mkdirSync(path.join(dir, '.sir/runs/receipts'), { recursive: true });
    fs.writeFileSync(path.join(dir, `.sir/runs/receipts/DEMO-${String(i).padStart(3, '0')}.json`), JSON.stringify({ task_id: `DEMO-${String(i).padStart(3, '0')}`, files_changed: files }));
  };
  const commitTask = (i, files) => {
    for (const f of files) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.appendFileSync(path.join(dir, f), `${i}\n`); }
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', `T-${i}`);
    work.setRunState(ctx, `DEMO-${String(i).padStart(3, '0')}`, { step: 'done', commit: git(dir, 'rev-parse', 'HEAD') });
  };
  for (let i = 1; i <= 3; i++) receipt(i, ['CHANGELOG.md', { path: `src/f${i}.js` }]);
  for (let i = 4; i <= 5; i++) commitTask(i, ['CHANGELOG.md', `src/f${i}.js`]);
  assert.deepEqual(hotFiles(ctx, dir), [], 'too few finished tasks to tell');
  receipt(6, ['src/f6.js']);
  receipt(7, ['CHANGELOG.md', 'work/notes.md', '.sir/x.json', `${dir}/.claude/worktrees/demo-007/src/f7.js`]);
  assert.deepEqual(hotFiles(ctx, dir), ['CHANGELOG.md'], 'never sir state');
});

test('batch-check: after the surveys, a task whose files now overlap waits for a later batch', () => {
  const dir = setup({ parallel: 3 });
  const [a, b] = status(dir).tasks.map((t) => t.id);
  assert.deepEqual(ids(status(dir)), [a, b]);
  cli(dir, ['task', 'state', b, '--json', jsonFile({ files: ['src/b.js', 'src/a.js'] })]);
  const r = cli(dir, ['build', 'batch-check', 'par', a, b]);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.keep, [a]);
  assert.deepEqual(r.json.defer, [b]);
  assert.ok(r.json.why.length);
});

test('parallel-stats: predicted against actual files, over the tasks with a commit', () => {
  const dir = setup({ parallel: 2 });
  const [a, b] = status(dir).tasks.map((t) => t.id);
  taskCommit(dir, a, { 'src/a.js': 'exports.a = 10;\n' });
  taskCommit(dir, b, { 'src/b.js': 'exports.b = 20;\n', 'src/a.js': 'exports.a = 30;\n' });
  const s = cli(dir, ['build', 'parallel-stats']).json;
  assert.equal(s.tasks, 2);
  assert.equal(s.missed, 1, 'b changed src/a.js without predicting it');
  assert.equal(s.pairs.predicted_disjoint, 1);
  assert.equal(s.pairs.actually_overlapped, 1);
});

// ------------------------------------------------------------------ checks that fail alongside other runs

test('checks: a failure while another checkout\'s checks ran, then a pass alone on the same tree, marks the checks parallel-unsafe', () => {
  const dir = setup({ parallel: 2, checks: { test: `test ! -f ${path.join(tmpdir('par-mark-'), 'm')}` } });
  const marker = JSON.parse(JSON.stringify(cli(dir, ['config', 'get', 'checks.test']).json.value)).replace(/^test ! -f /, '');
  const active = path.join(dir, '.sir/runs/checks-active');
  fs.mkdirSync(active, { recursive: true });
  fs.writeFileSync(path.join(active, 'other.json'), JSON.stringify({ pid: process.pid, cwd: tmpdir('par-other-') }));
  fs.writeFileSync(marker, '');
  const failed = cli(dir, ['checks', 'run', 'test']);
  assert.notEqual(failed.code, 0);
  assert.match(JSON.stringify(failed.json), /another/i, 'the failure says another checks run was active');
  fs.rmSync(path.join(active, 'other.json'));
  fs.rmSync(marker);
  assert.equal(cli(dir, ['checks', 'run', 'test']).code, 0);
  const s = status(dir);
  assert.equal(s.parallel_width, 1);
  assert.match(s.parallel_why.join(' '), /test/);
  assert.equal(cli(dir, ['build', 'parallel-reset']).code, 0);
  assert.equal(status(dir).parallel_width, 2);
});

test('checks: a failure alone, or a later pass on a changed tree, marks nothing', () => {
  const dir = setup({ parallel: 2, checks: { test: 'test ! -f src/bad.js' } });
  fs.writeFileSync(path.join(dir, 'src/bad.js'), '');
  assert.notEqual(cli(dir, ['checks', 'run', 'test']).code, 0, 'alone');
  fs.rmSync(path.join(dir, 'src/bad.js'));
  assert.equal(cli(dir, ['checks', 'run', 'test']).code, 0);
  const active = path.join(dir, '.sir/runs/checks-active');
  fs.mkdirSync(active, { recursive: true });
  fs.writeFileSync(path.join(active, 'other.json'), JSON.stringify({ pid: process.pid, cwd: tmpdir('par-other-') }));
  fs.writeFileSync(path.join(dir, 'src/bad.js'), '');
  assert.notEqual(cli(dir, ['checks', 'run', 'test']).code, 0, 'alongside');
  fs.rmSync(path.join(active, 'other.json'));
  fs.rmSync(path.join(dir, 'src/bad.js'));
  assert.equal(cli(dir, ['checks', 'run', 'test']).code, 0, 'passes on a different tree: the fix, not the neighbour');
  assert.equal(status(dir).parallel_width, 2);
});

test('batch: survey files recorded as the surveyor returns them ({path, lines, why}) count as the task\'s files', () => {
  const dir = setup({ parallel: 3 });
  const [a, b] = status(dir).tasks.map((t) => t.id);
  cli(dir, ['task', 'state', b, '--json', jsonFile({ files: [{ path: 'src/b.js', lines: '1-2', why: 'x' }, { path: 'src/a.js', lines: '1', why: 'y' }] })]);
  assert.deepEqual(ids(status(dir)), [a], 'b now shares src/a.js with a');
});

// ------------------------------------------------------------------ task branches from different starting points

// A task branch as a list of commits, cut from `from`: each entry is {files} (written, then committed) or
// {merge: <ref>} (that ref merged in with a merge commit). Recorded the way `sir task commit` records the last.
function taskBranch(dir, id, commits, { from = 'build/par' } = {}) {
  const wt = path.join(dir, '.claude/worktrees', id.toLowerCase());
  const base = git(dir, 'rev-parse', from);
  git(dir, 'worktree', 'add', '-q', wt, '-b', `worktree-${id.toLowerCase()}`, from);
  commits.forEach((c, i) => {
    if (c.merge) { git(wt, 'merge', '-q', '--no-ff', '-m', `Merge ${c.merge} into ${id}`, c.merge); return; }
    for (const [f, content] of Object.entries(c.files)) {
      fs.mkdirSync(path.dirname(path.join(wt, f)), { recursive: true });
      fs.writeFileSync(path.join(wt, f), content);
      git(wt, 'add', f);
    }
    git(wt, 'commit', '-q', '-m', i === commits.length - 1 ? `${id}: change` : `${id}: step ${i + 1}`);
  });
  const sha = git(wt, 'rev-parse', 'HEAD');
  cli(dir, ['task', 'state', id, '--json', jsonFile({ step: 'done', worktree: wt, branch: `worktree-${id.toLowerCase()}`, commit: sha, base_commit: base })]);
  return { wt, sha, base };
}
const reverifyPass = (dir, id) => {
  assert.equal(recordFromLog(dir, id, 'PASS').code, 0);
  const r = cli(dir, ['build', 'reverify', 'par', id]);
  assert.equal(r.code, 0, r.stdout);
};
const read = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');

test('integrate: two tasks cut from different build-branch commits, each with several commits, integrate in turn', () => {
  const dir = setup({ parallel: 3, checks: { test: 'test -f src/a.js && test -f src/b.js' } });
  const [a, b, c] = status(dir).tasks.map((t) => t.id);
  const x = git(dir, 'rev-parse', 'HEAD');
  // b is cut from X; a lands first (fast-forward), so the tip moves to Y; c is cut from Y.
  const tb = taskBranch(dir, b, [
    { files: { 'src/b.js': 'exports.b = 20;\n', 'src/b-helper.js': 'exports.h = 1;\n' } },
    { files: { 'src/b-helper.js': 'exports.h = 2;\n' } },
  ]);
  taskCommit(dir, a, { 'src/a.js': 'exports.a = 10;\n' });
  assert.equal(cli(dir, ['build', 'integrate', 'par', a]).json.mode, 'fast-forward');
  const y = git(dir, 'rev-parse', 'HEAD');
  const tc = taskBranch(dir, c, [
    { files: { 'src/c.js': 'exports.c = 3;\n', 'src/c-helper.js': 'exports.k = 1;\n' } },
    { files: { 'src/c-helper.js': 'exports.k = 2;\n' } },
    { files: { 'src/c.js': 'exports.c = 30;\n' } },
  ]);
  assert.equal(tb.base, x);
  assert.equal(tc.base, y);
  const rb = cli(dir, ['build', 'integrate', 'par', b]);
  assert.equal(rb.code, 0, rb.stdout);
  assert.equal(rb.json.mode, 'cherry-pick');
  assert.equal(rb.json.reverify, true, 'a pick still waits for its criteria to pass again');
  assert.equal(read(dir, 'src/b-helper.js'), 'exports.h = 2;\n', 'every commit of b since its base, not only the last');
  assert.equal(read(dir, 'src/b.js'), 'exports.b = 20;\n');
  reverifyPass(dir, b);
  const z = git(dir, 'rev-parse', 'HEAD');
  const rc = cli(dir, ['build', 'integrate', 'par', c]);
  assert.equal(rc.code, 0, rc.stdout);
  assert.equal(rc.json.reverify, true);
  reverifyPass(dir, c);
  assert.equal(read(dir, 'src/c.js'), 'exports.c = 30;\n');
  assert.equal(read(dir, 'src/c-helper.js'), 'exports.k = 2;\n');
  assert.equal(read(dir, 'src/a.js'), 'exports.a = 10;\n', 'nothing integrated before is undone');
  assert.equal(read(dir, 'src/b-helper.js'), 'exports.h = 2;\n');
  assert.equal(git(dir, 'rev-list', '--count', `${y}..${z}`), '1', 'one commit per picked task');
  assert.equal(git(dir, 'rev-list', '--count', `${z}..HEAD`), '1');
  assert.equal(git(dir, 'log', '-1', '--format=%s'), `${c}: change`, 'with the task\'s message');
  assert.equal(git(dir, 'rev-list', '--merges', '--count', 'HEAD'), '0', 'never a merge commit');
  assert.deepEqual(readState(dir).integrated, [a, b, c]);
  assert.equal(cli(dir, ['build', 'integrate', 'par', c]).json.already, true, 'idempotent');
});

test('integrate: a task branch that merged the build branch in is picked as its own changes only', () => {
  const dir = setup({ parallel: 3 });
  const [a, b, c] = status(dir).tasks.map((t) => t.id);
  taskCommit(dir, a, { 'src/a.js': 'exports.a = 10;\n' });
  const wtB = taskBranch(dir, b, [{ files: { 'src/b.js': 'exports.b = 20;\n' } }]).wt;
  assert.equal(cli(dir, ['build', 'integrate', 'par', a]).json.mode, 'fast-forward');
  // b catches up with the build branch by merging it, then commits once more: its tip has a merge under it.
  git(wtB, 'merge', '-q', '--no-ff', '-m', 'catch up', 'build/par');
  fs.writeFileSync(path.join(wtB, 'src/b2.js'), 'exports.b2 = 1;\n');
  git(wtB, 'add', 'src/b2.js');
  git(wtB, 'commit', '-q', '-m', `${b}: change`);
  cli(dir, ['task', 'state', b, '--json', jsonFile({ commit: git(wtB, 'rev-parse', 'HEAD') })]);
  taskCommit(dir, c, { 'src/c.js': 'exports.c = 3;\n' });
  assert.equal(cli(dir, ['build', 'integrate', 'par', c]).json.mode, 'fast-forward');
  const rb = cli(dir, ['build', 'integrate', 'par', b]);
  assert.equal(rb.code, 0, rb.stdout);
  assert.equal(rb.json.reverify, true);
  assert.equal(read(dir, 'src/b.js'), 'exports.b = 20;\n', 'the commit before the merge comes too');
  assert.equal(read(dir, 'src/b2.js'), 'exports.b2 = 1;\n');
  assert.equal(read(dir, 'src/c.js'), 'exports.c = 3;\n');
  assert.equal(git(dir, 'rev-list', '--merges', '--count', 'HEAD'), '0');
});

test('integrate: a task branch whose tip is a merge commit is picked, not refused', () => {
  const dir = setup({ parallel: 3 });
  const [a, b, c] = status(dir).tasks.map((t) => t.id);
  taskCommit(dir, a, { 'src/a.js': 'exports.a = 10;\n' });
  taskBranch(dir, b, [{ files: { 'src/b.js': 'exports.b = 20;\n' } }]);
  assert.equal(cli(dir, ['build', 'integrate', 'par', a]).json.mode, 'fast-forward');
  const wtB = path.join(dir, '.claude/worktrees', b.toLowerCase());
  git(wtB, 'merge', '-q', '--no-ff', '-m', `${b}: catch up`, 'build/par');
  cli(dir, ['task', 'state', b, '--json', jsonFile({ commit: git(wtB, 'rev-parse', 'HEAD') })]);
  taskCommit(dir, c, { 'src/c.js': 'exports.c = 3;\n' });
  assert.equal(cli(dir, ['build', 'integrate', 'par', c]).json.mode, 'fast-forward');
  const rb = cli(dir, ['build', 'integrate', 'par', b]);
  assert.equal(rb.code, 0, rb.stdout);
  assert.equal(rb.json.reverify, true);
  assert.equal(read(dir, 'src/b.js'), 'exports.b = 20;\n');
  assert.equal(git(dir, 'rev-list', '--merges', '--count', 'HEAD'), '0');
});

// ------------------------------------------------------------------ registry files every task appends to

test('appendMerge: both sides only appended at the same point: base, ours, then theirs; anything else is null', () => {
  const { appendMerge } = require('../lib/build');
  assert.equal(appendMerge('a\n', 'a\nb\n', 'a\nc\n'), 'a\nb\nc\n', 'appended at the end');
  assert.equal(appendMerge('a\nz\n', 'a\nb\nz\n', 'a\nc\nd\nz\n'), 'a\nb\nc\nd\nz\n', 'one block each, inside the file');
  assert.equal(appendMerge('a', 'a\nb', 'a\nc'), 'a\nb\nc', 'no final newline');
  assert.equal(appendMerge('', 'b\n', 'c\n'), 'b\nc\n', 'an empty file');
  assert.equal(appendMerge('a\nb\n', 'a\nx\n', 'a\nb\nc\n'), null, 'ours changed a line');
  assert.equal(appendMerge('a\nb\n', 'a\nb\nc\n', 'b\nc\n'), null, 'theirs removed a line');
  assert.equal(appendMerge('a\nb\n', 'a\nx\nb\n', 'a\nb\ny\n'), null, 'two insertion points');
  assert.equal(appendMerge('a\nb\n', 'x\na\nb\ny\n', 'a\nb\nc\n'), null, 'two blocks on one side');
  assert.equal(appendMerge('a\n', 'a\n', 'a\nc\n'), null, 'one side added nothing');
});

test('appendShapes: one hunk of added lines is an append; a removed line or two hunks is not', () => {
  const { appendShapes } = require('../lib/build');
  const diff = [
    'diff --git a/m.txt b/m.txt', '--- a/m.txt', '+++ b/m.txt', '@@ -3,0 +4,2 @@', '+x', '+y',
    'diff --git a/r.txt b/r.txt', '--- a/r.txt', '+++ b/r.txt', '@@ -1 +1 @@', '-a', '+b',
    'diff --git a/t.txt b/t.txt', '--- a/t.txt', '+++ b/t.txt', '@@ -1,0 +2 @@', '+x', '@@ -5,0 +7 @@', '+y',
    'diff --git a/n.txt b/n.txt', 'new file mode 100644', '--- /dev/null', '+++ b/n.txt', '@@ -0,0 +1 @@', '+x',
    'diff --git a/d.txt b/d.txt', 'deleted file mode 100644', '--- a/d.txt', '+++ /dev/null', '@@ -1 +0,0 @@', '-x',
  ].join('\n');
  assert.deepEqual([...appendShapes(diff)], [['m.txt', true], ['r.txt', false], ['t.txt', false], ['n.txt', true]]);
});

// Finished tasks (run state with a commit) that each changed `file` on the build branch, the way earlier batches did.
function seedTasks(dir, n, file, change = (text, i) => `${text}old ${i}\n`) {
  const work = require('../lib/work');
  const ctx = work.context(dir);
  for (let i = 1; i <= n; i++) {
    const p = path.join(dir, file);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, change(fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '', i));
    git(dir, 'add', file);
    git(dir, 'commit', '-q', '-m', `OLD-${i}: change`);
    work.setRunState(ctx, `OLD-${String(i).padStart(3, '0')}`, { step: 'done', commit: git(dir, 'rev-parse', 'HEAD') });
  }
}

test('hotAppend: a hot file recent tasks mostly append to is named, with a one-line suggestion; a hot file they rewrite is not', () => {
  const { hotAppend } = require('../lib/build');
  const work = require('../lib/work');
  const dir = initRepo({ 'tests/matrix.json': '' });
  seedTasks(dir, 6, 'tests/matrix.json');
  const ctx = work.context(dir);
  // Each of these rewrites a line of reg.txt too: hot, but not by appending.
  for (let i = 7; i <= 8; i++) {
    fs.writeFileSync(path.join(dir, 'reg.txt'), `v${i}\n`);
    fs.appendFileSync(path.join(dir, 'tests/matrix.json'), `old ${i}\n`);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', `OLD-${i}: change`);
    work.setRunState(ctx, `OLD-00${i}`, { step: 'done', commit: git(dir, 'rev-parse', 'HEAD') });
  }
  fs.writeFileSync(path.join(dir, 'tests/matrix.json'), 'rewritten\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'OLD-9: rewrite');
  work.setRunState(ctx, 'OLD-009', { step: 'done', commit: git(dir, 'rev-parse', 'HEAD') });
  for (let i = 10; i <= 11; i++) {
    fs.writeFileSync(path.join(dir, 'reg.txt'), `v${i}\n`);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', `OLD-${i}: change`);
    work.setRunState(ctx, `OLD-0${i}`, { step: 'done', commit: git(dir, 'rev-parse', 'HEAD') });
  }
  const h = hotAppend(ctx, dir);
  assert.deepEqual(h.map((x) => x.file), ['tests/matrix.json'], 'reg.txt is hot but rewritten each time');
  assert.equal(h[0].changed, 9);
  assert.equal(h[0].tasks, 11);
  assert.equal(h[0].appends, 8);
  assert.equal(h[0].read, 9);
  assert.equal(h[0].suggestion, 'tests/matrix.json changes in 9 of 11 recent tasks, by appending in 8 of the 9 sir read: split it into one fragment per task (e.g. tests/matrix.d/<task>.json) so tasks stop conflicting');
  assert.deepEqual(hotAppend(work.context(initRepo({})), dir), [], 'nothing hot, no git calls');
});

test('hot_append: sir build status and sir build parallel-stats name the append-only hot file with the suggestion', () => {
  const dir = setup({ parallel: 2 });
  seedTasks(dir, 6, 'Registry');
  const s = status(dir);
  assert.deepEqual(s.hot_append.map((x) => x.file), ['Registry']);
  assert.match(s.hot_append[0].suggestion, /^Registry changes in 6 of 6 recent tasks, by appending in 6 of the 6 sir read: split it into one fragment per task \(e\.g\. Registry\.d\/<task>\) so tasks stop conflicting$/);
  assert.ok(s.parallel_why.includes(s.hot_append[0].suggestion), 'in parallel_why too');
  assert.deepEqual(cli(dir, ['build', 'parallel-stats']).json.hot_append, s.hot_append);
});

// Two batch-mates that both append to a registry file that earlier tasks only ever appended to.
function appendingPair(bChange) {
  const dir = setup({ parallel: 2, checks: { test: 'test -f tests/matrix.txt' } });
  const [a, b] = status(dir).tasks.map((t) => t.id);
  seedTasks(dir, 6, 'tests/matrix.txt');
  const before = read(dir, 'tests/matrix.txt');
  taskCommit(dir, a, { 'src/a.js': 'exports.a = 10;\n', 'tests/matrix.txt': `${before}a 1\na 2\n` });
  taskCommit(dir, b, { 'src/b.js': 'exports.b = 20;\n', 'tests/matrix.txt': bChange(before) });
  assert.equal(cli(dir, ['build', 'integrate', 'par', a]).json.mode, 'fast-forward');
  return { dir, a, b, before };
}

test('integrate: a conflict where both sides only appended to an append-only hot file keeps both blocks, then the checks and re-verification judge it', () => {
  const { dir, a, b, before } = appendingPair((t) => `${t}b 1\n`);
  const r = cli(dir, ['build', 'integrate', 'par', b]);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.appends_merged, ['tests/matrix.txt']);
  assert.equal(r.json.reverify, true, 'still re-verified on the build branch');
  assert.equal(read(dir, 'tests/matrix.txt'), `${before}a 1\na 2\nb 1\n`, 'the build branch\'s block, then the task\'s');
  assert.equal(read(dir, 'src/b.js'), 'exports.b = 20;\n');
  assert.ok(!fs.existsSync(path.join(dir, '.git/CHERRY_PICK_HEAD')), 'the pick is finished');
  assert.equal(git(dir, 'log', '-1', '--format=%s'), `${b}: change`);
  assert.ok(!status(dir).tasks.find((t) => t.id === b).integrated, 'not integrated before its criteria pass again');
  reverifyPass(dir, b);
  const { parallelLines } = require('../lib/build');
  assert.ok(parallelLines(readState(dir)).some((l) => l.includes(`${b} (tests/matrix.txt)`)), 'the PR body says sir merged it');
  assert.deepEqual(readState(dir).integrated, [a, b]);
});

test('integrate: an append-only hot file where the task also changed a line still conflicts and requeues', () => {
  const { dir, b } = appendingPair((t) => `${t.replace('old 1\n', 'old one\n')}b 1\n`);
  const head = git(dir, 'rev-parse', 'HEAD');
  const r = cli(dir, ['build', 'integrate', 'par', b]);
  assert.equal(r.code, 1);
  assert.equal(r.json.requeued, true);
  assert.match(r.json.reason, /conflict/);
  assert.equal(git(dir, 'rev-parse', 'HEAD'), head);
  assert.equal(git(dir, 'status', '--porcelain', '--', 'tests', 'src'), '', 'nothing half-merged left');
});

test('integrate: two appends to a file that is not hot still conflict and requeue', () => {
  const dir = setup({ parallel: 2 });
  const [a, b] = status(dir).tasks.map((t) => t.id);
  taskCommit(dir, a, { 'notes.txt': 'a\n' });
  taskCommit(dir, b, { 'notes.txt': 'b\n' });
  assert.equal(cli(dir, ['build', 'integrate', 'par', a]).code, 0);
  const r = cli(dir, ['build', 'integrate', 'par', b]);
  assert.equal(r.json.requeued, true);
});

test('the skills describe the whole-change pick and the append merge, and the build reports hot_append without restructuring', () => {
  const root = path.join(__dirname, '..');
  const doSkill = fs.readFileSync(path.join(root, 'skills/do/SKILL.md'), 'utf8');
  const batch = doSkill.slice(doSkill.indexOf('### A batch'));
  assert.match(batch, /whole change since its branch met the build branch/);
  assert.match(batch, /`appends_merged`[^\n]*re-verified/);
  assert.match(batch, /Never resolve a conflict yourself/);
  const buildSkill = fs.readFileSync(path.join(root, 'skills/build/SKILL.md'), 'utf8');
  assert.match(buildSkill, /`hot_append`[^\n]*never restructure the project/);
  assert.match(buildSkill, /^Registry files: <hot_append\[\]\.suggestion/m, 'the report carries the suggestions');
  const arch = fs.readFileSync(path.join(root, 'docs/architecture.md'), 'utf8');
  assert.match(arch, /`git merge-base`, or its `base_commit`/);
  assert.match(arch, /append-only hot file[^\n]*`appendMerge`[^\n]*sir build reverify/);
  // The safety argument lives next to the code that relies on it.
  const src = fs.readFileSync(path.join(root, 'lib/build.js'), 'utf8');
  assert.match(src, /\/\/ Safety: `insertion` proves each side is exactly the base plus one inserted block/);
});

test('batch: an append-only hot file keeps no tasks apart; integrate merges their appends, and other hot files still do', () => {
  const { selectBatch } = require('../lib/build');
  const t = (id, files) => ({ id, files, depends_on: [], integrated: false });
  const tasks = [t('A-1', ['src/a.js', 'tests/matrix.json']), t('A-2', ['src/b.js', 'tests/matrix.json']), t('A-3', ['src/c.js'])];
  const hot = ['tests/matrix.json'];
  assert.deepEqual(selectBatch(tasks, { parallel: 3, hot }).map((x) => x.id), ['A-1'], 'a hot file counts as every task\'s');
  const why = [];
  assert.deepEqual(selectBatch(tasks, { parallel: 3, hot, hot_append: [{ file: 'tests/matrix.json' }] }, why).map((x) => x.id), ['A-1', 'A-2', 'A-3']);
  assert.ok(!why.some((w) => /tests\/matrix\.json/.test(w)), why.join(' | '));
  assert.deepEqual(selectBatch([t('A-1', ['Makefile']), t('A-2', ['Makefile'])], { parallel: 3, hot: ['Makefile'], hot_append: [{ file: 'tests/matrix.json' }] }).map((x) => x.id), ['A-1']);
});
