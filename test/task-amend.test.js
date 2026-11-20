'use strict';
// `sir task amend` (5.14.0): under /sir:yolo nobody is there to repin, so the session corrects a pinned criterion
// it found wrong and the PR lists the change. a real /sir:yolo run (2026-11-15) stopped twice for this: APP-058's
// quoted command and APP-079's DST boundary instant, each waiting hours for the owner to edit and repin.
// It may never make a task pass by rewording what it must do: a judged criterion, an allow-test criterion and a
// third amendment are refused, and only the main thread of the /sir:yolo session may run it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, cli } = require('./helpers');
const policy = require('../lib/policy');
const task = require('../lib/task');

const SESSION = 'amend-s1';
const CONTRACT = {
  title: 'Weekly report counts events',
  goal: 'report counts events by local date.',
  acceptance_criteria: [
    '`report --from 2026-11-01` counts a event at 2026-11-01T07:00:00Z but not one at 2026-11-01T06:59:59Z',
    '`report --to 2026-11-15` prints events 1 for the fixture database',
  ],
};

// A task implementing (criteria pinned) and, with `yolo`, an active /sir:yolo run for SESSION building `weekly`.
function setup({ yolo = true } = {}) {
  const dir = initRepo({ 'src/report.js': 'exports.report = () => 0;\n' });
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'base');
  const add = cli(dir, ['task', 'add', '--json', JSON.stringify(CONTRACT)]);
  assert.equal(add.code, 0, add.stdout + add.stderr);
  const id = add.json.id;
  const base = git(dir, 'rev-parse', 'HEAD');
  assert.equal(cli(dir, ['task', 'state', id, '--json', JSON.stringify({ step: 'implementing', base_commit: base })]).code, 0);
  const runs = path.join(dir, '.sir', 'runs');
  fs.mkdirSync(path.join(runs, 'build', 'weekly'), { recursive: true });
  fs.writeFileSync(path.join(runs, 'build', 'weekly', 'state.json'), JSON.stringify({ slug: 'weekly', branch: 'build/weekly', started: new Date().toISOString(), integrated: [], stopped: null }));
  if (yolo) {
    fs.mkdirSync(path.join(runs, 'yolo', 'growth'), { recursive: true });
    fs.writeFileSync(path.join(runs, 'yolo', 'growth', 'state.json'), JSON.stringify({ initiative: 'growth', session: SESSION, started: new Date().toISOString(), queue: [{ slug: 'weekly', phase: '1', brief: 'work/briefs/weekly.md' }], merged: {}, stopped: null, done: null }));
    fs.writeFileSync(path.join(runs, 'yolo-marker.json'), JSON.stringify({ skill: 'yolo', initiative: 'growth', session_id: SESSION, branch: 'build/weekly', set_at: new Date().toISOString(), expires: new Date(Date.now() + 3600e3).toISOString() }));
  }
  return { dir, id, file: path.join(dir, 'work', 'tasks', `${id}.md`) };
}

const FIX = { index: 1, text: '`report --from 2026-11-01` counts a event at 2026-11-01T06:00:00Z but not one at 2026-11-01T05:59:59Z', reason: 'DST ends 2026-11-01T08:00Z, so 06:59:59Z is already Nov 1 local time (the spec counts the local date)' };
const amend = (dir, id, inp, session = SESSION) => cli(dir, ['task', 'amend', id, '--session', session, '--json', JSON.stringify(inp)]);
const pass = (n) => ({ results: Array.from({ length: n }, (_, i) => ({ index: i + 1, verdict: 'PASS', method: 'enumerate', evidence: 'e' })) });

test('under /sir:yolo, task amend corrects a wrong criterion in the contract and the pin, and records it as an assumption', () => {
  const { dir, id, file } = setup();
  const r = amend(dir, id, FIX);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.assumption, 1);
  const parsed = task.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(parsed.acceptance_criteria.length, 2);
  assert.equal(parsed.acceptance_criteria[0].text, FIX.text);
  assert.equal(parsed.acceptance_criteria[1].text, CONTRACT.acceptance_criteria[1], 'the other criterion is untouched');
  const st = cli(dir, ['task', 'state', id]).json;
  assert.equal(st.ac_pin.texts[0], FIX.text);
  assert.equal(st.ac_amendments.length, 1);
  assert.equal(st.ac_amendments[0].from, CONTRACT.acceptance_criteria[0]);
  const assumptions = fs.readFileSync(path.join(dir, 'work', 'specs', 'weekly', 'assumptions.md'), 'utf8');
  assert.match(assumptions, new RegExp(`${id} AC1 was wrong`));
  assert.match(assumptions, /DST ends/);
  // verify record expects the amended criteria, and the pin still holds against a later rewording.
  const ok = cli(dir, ['verify', 'record', id, '--json', JSON.stringify(pass(2))]);
  assert.doesNotMatch(ok.stdout + ok.stderr, /acceptance criteria changed/, ok.stdout + ok.stderr);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('events 1', 'events 2'));
  assert.match(cli(dir, ['verify', 'record', id, '--json', JSON.stringify(pass(2))]).stdout, /acceptance criteria changed .*: AC2/);
});

// 5.25.0: outside an active /sir:yolo run (or for another session, or with --propose) amend no longer refuses; it
// proposes, and the contract and the pin stay exactly as they were (test/task-amend-proposal.test.js covers the rest).
test('task amend never applies outside an active /sir:yolo run, for another session, or with --propose: it only proposes', () => {
  const a = setup({ yolo: false });
  const before = fs.readFileSync(a.file, 'utf8');
  const r = amend(a.dir, a.id, FIX);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.proposed, true);
  assert.equal(fs.readFileSync(a.file, 'utf8'), before, 'the contract is unchanged');
  assert.equal(cli(a.dir, ['task', 'state', a.id]).json.ac_pin.texts[0], CONTRACT.acceptance_criteria[0], 'the pin is unchanged');
  const b = setup();
  for (const args of [[b.id, '--session', 'someone-else'], [b.id, '--session', SESSION, '--propose']]) {
    const p = cli(b.dir, ['task', 'amend', ...args, '--json', JSON.stringify(FIX)]);
    assert.equal(p.json && p.json.proposed, true, p.stdout + p.stderr);
  }
  assert.equal(cli(b.dir, ['task', 'state', b.id]).json.ac_pin.texts[0], CONTRACT.acceptance_criteria[0], 'the pin is unchanged');
  assert.equal(task.parse(fs.readFileSync(b.file, 'utf8')).acceptance_criteria[0].text, CONTRACT.acceptance_criteria[0], 'the contract is unchanged');
  assert.equal(cli(b.dir, ['task', 'state', b.id]).json.ac_amendments, undefined);
});

test('task amend never rewords a judged criterion: a logged verifier return or a recorded verdict refuses it', () => {
  const { dir, id } = setup();
  fs.appendFileSync(path.join(dir, '.sir', 'runs', 'verdicts.jsonl'), JSON.stringify({ ts: new Date().toISOString(), agent: 'ac-verifier', task_id: id, ac_index: 1, outcome: 'FAIL', evidence: 'counts 06:59:59Z' }) + '\n');
  const r = amend(dir, id, FIX);
  assert.notEqual(r.code, 0);
  assert.match(r.stdout + r.stderr, /AC1 has been judged by a verifier or refuter/);
  const t = setup();
  const rec = cli(t.dir, ['verify', 'record', t.id, '--json', JSON.stringify({ results: [{ index: 1, verdict: 'PASS', method: 'enumerate', evidence: 'e' }, { index: 2, verdict: 'FAIL', method: 'enumerate', evidence: 'e' }] })]);
  assert.deepEqual(rec.json.failing, [2], rec.stdout + rec.stderr);
  const r2 = amend(t.dir, t.id, { index: 2, text: '`report --to 2026-11-15` prints events 2 for the fixture database', reason: 'r' });
  assert.match(r2.stdout + r2.stderr, /AC2 has been judged/);
});

test('task amend refuses an allow-test criterion, a third amendment, an empty reason and an unknown index', () => {
  const { dir, id } = setup();
  assert.match(amend(dir, id, { ...FIX, reason: ' ' }).stderr + amend(dir, id, { ...FIX, reason: ' ' }).stdout, /reason is required/);
  assert.match(amend(dir, id, { ...FIX, index: 9 }).stdout + amend(dir, id, { ...FIX, index: 9 }).stderr, /has no pinned AC9/);
  assert.equal(amend(dir, id, FIX).code, 0);
  assert.equal(amend(dir, id, { index: 2, text: '`report --to 2026-11-15` prints events 1 for the fixture database (fixture: two calls)', reason: 'r' }).code, 0);
  const third = amend(dir, id, { index: 1, text: FIX.text + ' exactly', reason: 'r' });
  assert.match(third.stdout + third.stderr, /already has 2 amended criteria/);
  const g = require('../lib/test-guard');
  const st = { ac_pin: { texts: ['a', 'The changes to existing test `t.js` keep every behavior'] }, allowed_tests: [{ path: 't.js', ac_text: 'The changes to existing test `t.js` keep every behavior' }] };
  assert.match(g.amendIssue({ id, index: 2, text: 'x y z w', state: st }), /allow-test/);
});

test('task state never takes ac_amendments from --json', () => {
  const { dir, id } = setup();
  assert.notEqual(cli(dir, ['task', 'state', id, '--json', JSON.stringify({ ac_amendments: [] })]).code, 0);
});

test('the gate allows task amend only to the main thread of the /sir:yolo session', () => {
  const { dir, id } = setup();
  const cmd = `node "/p/sir/bin/sir.js" task amend ${id} --session ${SESSION} --json .sir/runs/input/amend.json`;
  const ev = (sessionId, agentType = null) => policy.evaluate({ toolName: 'Bash', toolInput: { command: cmd }, cwd: dir, sessionId, agentType });
  assert.notEqual(ev(SESSION).decision, 'deny', JSON.stringify(ev(SESSION)));
  for (const d of [ev('other'), ev(SESSION, 'sir:implementer')]) {
    assert.equal(d.decision, 'deny');
    assert.equal(d.rule, 'owner-only');
  }
  fs.rmSync(path.join(dir, '.sir', 'runs', 'yolo-marker.json'));
  assert.equal(ev(SESSION).decision, 'deny');
});

// A verifier's UNCLEAR on a clear criterion whose check the gate blocked led the stop report to suggest rewording it
// to inspect the implementer's build output (project C): a weaker check. The shared procedure now tells the two
// kinds apart, and an UNCLEAR is a judgement amend refuses.
test('an UNCLEAR stop never proposes weakening a clear criterion, and amend refuses an UNCLEAR one', () => {
  const doc = fs.readFileSync(path.join(__dirname, '..', 'skills', '_shared', 'ac-verification.md'), 'utf8');
  const six = doc.slice(doc.indexOf('## 6. UNCLEAR stops'));
  assert.match(six, /\*\*The criterion is vague\*\*/);
  assert.match(six, /\*\*The criterion is clear, but the check could not run\*\*/);
  assert.match(six, /never to the criterion/);
  assert.match(six, /Never suggest rewording it into something weaker/);
  assert.doesNotMatch(six, /^Any UNCLEAR:[^\n]*Suggest a sharper wording\./m, 'no blanket rewording advice');
  const { dir, id } = setup();
  fs.appendFileSync(path.join(dir, '.sir', 'runs', 'verdicts.jsonl'), JSON.stringify({ ts: new Date().toISOString(), agent: 'ac-verifier', task_id: id, ac_index: 1, outcome: 'UNCLEAR', evidence: 'the gate denied the build in a temp copy' }) + '\n');
  const r = amend(dir, id, FIX);
  assert.notEqual(r.code, 0);
  assert.match(r.stdout + r.stderr, /AC1 has been judged/);
});
