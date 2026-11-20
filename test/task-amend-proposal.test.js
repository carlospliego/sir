'use strict';
// `sir task amend --propose` and `sir task repin --accept` (5.25.0). Outside /sir:yolo a wrong pinned criterion cost a
// round trip with the owner every time (project D): amend was refused, the gate denied repin, so the owner hand-edited
// the contract and then re-pinned. Now the session proposes the correction (same checks as amend, nothing changes) and
// the owner accepts it with one command typed in Claude Code (`! node <sir.js> task repin <ID> --accept`), which runs
// outside the model's tool calls. The owner still decides: no Claude session may accept, re-pin or apply an amendment
// outside the /sir:yolo session, and no subagent may even propose.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, cli } = require('./helpers');
const policy = require('../lib/policy');
const task = require('../lib/task');

const SESSION = 'prop-s1';
const SIR = path.join(__dirname, '..', 'bin', 'sir.js');
const CONTRACT = {
  title: 'Weekly report counts events',
  goal: 'report counts events by local date.',
  acceptance_criteria: [
    '`report --from 2026-11-01` counts a event at 2026-11-01T07:00:00Z but not one at 2026-11-01T06:59:59Z',
    '`report --to 2026-11-15` prints events 1 for the fixture database',
    '`report --help` prints the usage line `report [--from DATE] [--to DATE]`',
  ],
};
const FIX1 = { index: 1, text: '`report --from 2026-11-01` counts a event at 2026-11-01T06:00:00Z but not one at 2026-11-01T05:59:59Z', reason: 'DST ends 2026-11-01T08:00Z, so 06:59:59Z is already Nov 1 local time (the spec counts the local date)' };
const FIX2 = { index: 2, text: '`report --to 2026-11-15` prints events 2 for the fixture database', reason: 'the fixture database holds two events before 2026-11-15 (test/fixtures/events.sql)' };

// A task implementing (criteria pinned), with no /sir:yolo run.
function setup() {
  const dir = initRepo({ 'src/report.js': 'exports.report = () => 0;\n' });
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'base');
  const add = cli(dir, ['task', 'add', '--json', JSON.stringify(CONTRACT)]);
  assert.equal(add.code, 0, add.stdout + add.stderr);
  const id = add.json.id;
  assert.equal(cli(dir, ['task', 'state', id, '--json', JSON.stringify({ step: 'implementing', base_commit: git(dir, 'rev-parse', 'HEAD') })]).code, 0);
  return { dir, id, file: path.join(dir, 'work', 'tasks', `${id}.md`), proposal: path.join(dir, '.sir', 'runs', 'tasks', id, 'amend-proposal.json') };
}
const propose = (dir, id, inp, extra = ['--propose']) => cli(dir, ['task', 'amend', id, '--session', SESSION, ...extra, '--json', JSON.stringify(inp)]);
const msg = (r) => r.stdout + r.stderr;
const texts = (file) => task.parse(fs.readFileSync(file, 'utf8')).acceptance_criteria.map((a) => a.text);

test('outside /sir:yolo, task amend proposes: it writes the proposal, changes neither the contract nor the pin, and names the one owner command', () => {
  const { dir, id, file, proposal } = setup();
  const before = fs.readFileSync(file, 'utf8');
  const pin = cli(dir, ['task', 'state', id]).json.ac_pin;
  for (const extra of [['--propose'], []]) {
    fs.rmSync(proposal, { force: true });
    const r = propose(dir, id, FIX1, extra);
    assert.equal(r.code, 0, r.stdout + msg(r));
    assert.equal(r.json.proposed, true);
    assert.equal(fs.readFileSync(file, 'utf8'), before, 'the contract is unchanged');
    assert.deepEqual(cli(dir, ['task', 'state', id]).json.ac_pin, pin, 'the pin is unchanged');
    assert.equal(cli(dir, ['task', 'state', id]).json.ac_amendments, undefined, 'nothing is recorded as amended');
    const p = JSON.parse(fs.readFileSync(proposal, 'utf8'));
    assert.equal(p.proposals.length, 1);
    const [one] = p.proposals;
    assert.equal(one.index, 1);
    assert.equal(one.from, CONTRACT.acceptance_criteria[0]);
    assert.equal(one.to, FIX1.text);
    assert.equal(one.reason, FIX1.reason);
    assert.equal(one.session, SESSION);
    assert.ok(Date.parse(one.at));
    assert.match(r.json.owner_command, /^! node "[^"]+" task repin [A-Z]+-\d+ --accept --cwd "[^"]+"$/);
    assert.ok(r.json.owner_command.includes(`"${SIR}"`), r.json.owner_command);
    assert.ok(r.json.owner_command.includes(` task repin ${id} --accept`));
    assert.equal(r.json.changes.length, 1);
    assert.match(r.json.changes[0], /^AC1: ".*T07:00:00Z.*" -> ".*T06:00:00Z.*"/);
    assert.match(r.json.tell_owner, /! node/);
    assert.match(r.json.tell_owner, /--accept/);
    assert.equal(r.json.proposal, path.relative(dir, proposal));
  }
});

test('proposals for one task are kept as a list; a second proposal for the same criterion replaces the first', () => {
  const { dir, id, proposal } = setup();
  assert.equal(propose(dir, id, FIX1).code, 0);
  const r = propose(dir, id, FIX2);
  assert.equal(r.code, 0, r.stdout + msg(r));
  assert.equal(r.json.changes.length, 2, 'the owner sees everything --accept will change');
  assert.deepEqual(JSON.parse(fs.readFileSync(proposal, 'utf8')).proposals.map((p) => p.index), [1, 2]);
  const again = propose(dir, id, { ...FIX1, text: FIX1.text + ' (local time)' });
  assert.equal(again.code, 0, again.stdout + again.stderr);
  const ps = JSON.parse(fs.readFileSync(proposal, 'utf8')).proposals;
  assert.deepEqual(ps.map((p) => p.index), [2, 1]);
  assert.match(ps[1].to, /\(local time\)$/);
});

test('a proposal runs the same checks as amend: a judged criterion, an unknown index and an empty reason are refused, and the cap counts pending proposals', () => {
  const { dir, id, proposal } = setup();
  fs.appendFileSync(path.join(dir, '.sir', 'runs', 'verdicts.jsonl'), JSON.stringify({ ts: new Date().toISOString(), agent: 'ac-verifier', task_id: id, ac_index: 3, outcome: 'FAIL', evidence: 'e' }) + '\n');
  const judged = propose(dir, id, { index: 3, text: '`report --help` prints a usage line', reason: 'r' });
  assert.notEqual(judged.code, 0);
  assert.match(judged.stdout + judged.stderr, /AC3 has been judged by a verifier or refuter/);
  assert.match(msg(propose(dir, id, { ...FIX1, index: 9 })), /has no pinned AC9/);
  assert.match(msg(propose(dir, id, { ...FIX1, reason: '' })), /reason is required/);
  assert.ok(!fs.existsSync(proposal), 'a refused proposal writes nothing');
  const c = setup();
  assert.equal(propose(c.dir, c.id, FIX1).code, 0);
  assert.equal(propose(c.dir, c.id, FIX2).code, 0);
  const third = propose(c.dir, c.id, { index: 3, text: '`report --help` prints the usage line `report [--from D] [--to D]`', reason: 'r' });
  assert.match(msg(third), /already has 2 amended criteria/);
  assert.match(msg(third), /task repin/, 'the cap names what the owner does');
  assert.equal(propose(c.dir, c.id, { ...FIX2, text: FIX2.text + ' exactly' }).code, 0, 'replacing a pending proposal is not one more');
});

test('task repin --accept applies every pending proposal to the contract and the pin, records them, and deletes the proposal', () => {
  const { dir, id, file, proposal } = setup();
  assert.equal(propose(dir, id, FIX1).code, 0);
  assert.equal(propose(dir, id, FIX2).code, 0);
  const r = cli(dir, ['task', 'repin', id, '--accept']);
  assert.equal(r.code, 0, r.stdout + msg(r));
  assert.deepEqual(r.json.applied.map((a) => a.index), [1, 2]);
  assert.deepEqual(r.json.refused, []);
  assert.deepEqual(texts(file), [FIX1.text, FIX2.text, CONTRACT.acceptance_criteria[2]]);
  const st = cli(dir, ['task', 'state', id]).json;
  assert.deepEqual(st.ac_pin.texts, [FIX1.text, FIX2.text, CONTRACT.acceptance_criteria[2]]);
  assert.equal(st.ac_amendments.length, 2);
  assert.equal(st.ac_amendments[0].from, CONTRACT.acceptance_criteria[0]);
  assert.equal(st.ac_amendments[0].to, FIX1.text);
  assert.equal(st.ac_amendments[0].reason, FIX1.reason);
  assert.equal(st.ac_amendments[0].proposed_by, SESSION);
  assert.equal(st.ac_amendments[0].accepted_by, 'owner');
  assert.ok(!fs.existsSync(proposal), 'the proposal is gone');
  // verify record expects the accepted criteria, and the pin still holds against a later rewording.
  const pass = { results: [1, 2, 3].map((index) => ({ index, verdict: 'PASS', method: 'enumerate', evidence: 'e' })) };
  assert.doesNotMatch(cli(dir, ['verify', 'record', id, '--json', JSON.stringify(pass)]).stdout, /acceptance criteria changed/);
});

test('task repin --accept refuses a proposal whose criterion no longer reads what it proposed to change, names it, and applies the rest', () => {
  const { dir, id, file, proposal } = setup();
  assert.equal(propose(dir, id, FIX1).code, 0);
  assert.equal(propose(dir, id, FIX2).code, 0);
  // Someone edited AC2 after the proposal (and re-pinned it): the proposal is stale.
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('prints events 1', 'prints events 3'));
  assert.equal(cli(dir, ['task', 'repin', id]).code, 0);
  const r = cli(dir, ['task', 'repin', id, '--accept']);
  assert.notEqual(r.code, 0, 'a refused proposal is never silent');
  assert.deepEqual(r.json.applied.map((a) => a.index), [1]);
  assert.equal(r.json.refused.length, 1);
  assert.equal(r.json.refused[0].index, 2);
  assert.match(r.json.refused[0].why, /AC2 .*now reads ".*events 3.*", not ".*events 1.*"/);
  assert.match(r.json.refused[0].why, /sir task amend/);
  const t = texts(file);
  assert.equal(t[0], FIX1.text);
  assert.match(t[1], /events 3/, 'the refused proposal changed nothing');
  assert.ok(!fs.existsSync(proposal), 'stale proposals are dropped, not retried forever');
});

test('task repin --accept changes only what the proposals list: other drift from the pin stays refused by verify record', () => {
  const { dir, id, file } = setup();
  assert.equal(propose(dir, id, FIX1).code, 0);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('prints the usage line', 'prints a line'));
  assert.equal(cli(dir, ['task', 'repin', id, '--accept']).code, 0);
  assert.equal(cli(dir, ['task', 'state', id]).json.ac_pin.texts[2], CONTRACT.acceptance_criteria[2], 'the unproposed edit is not pinned');
  const pass = { results: [1, 2, 3].map((index) => ({ index, verdict: 'PASS', method: 'enumerate', evidence: 'e' })) };
  assert.match(cli(dir, ['verify', 'record', id, '--json', JSON.stringify(pass)]).stdout, /acceptance criteria changed .*: AC3/);
});

test('task repin --accept with nothing pending says so; plain task repin keeps today\'s behavior and leaves proposals alone', () => {
  const { dir, id, file, proposal } = setup();
  const none = cli(dir, ['task', 'repin', id, '--accept']);
  assert.notEqual(none.code, 0);
  assert.match(none.stdout + none.stderr, /no amendment proposal for/);
  assert.equal(propose(dir, id, FIX1).code, 0);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('prints events 1', 'prints events 1 exactly'));
  assert.equal(cli(dir, ['task', 'repin', id]).code, 0);
  assert.match(cli(dir, ['task', 'state', id]).json.ac_pin.texts[1], /events 1 exactly/);
  assert.ok(fs.existsSync(proposal), 'plain repin does not accept proposals');
});

// --- the gate -------------------------------------------------------------------------------------------------------

const ev = (dir, command, { sessionId = SESSION, agentType = null } = {}) => policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: dir, sessionId, agentType });

test('the gate lets the main thread propose outside /sir:yolo, never a subagent, and never an amend that could apply', () => {
  const { dir, id } = setup();
  const prop = `node "/p/sir/bin/sir.js" task amend ${id} --session ${SESSION} --propose --json .sir/runs/input/amend-${id}-1.json`;
  assert.notEqual(ev(dir, prop).decision, 'deny', JSON.stringify(ev(dir, prop)));
  for (const agentType of ['sir:implementer', 'sir:ac-verifier', 'general-purpose']) {
    const d = ev(dir, prop, { agentType });
    assert.equal(d.decision, 'deny', agentType);
    assert.equal(d.rule, 'owner-only');
  }
  // Without --propose, amend applies when a /sir:yolo run is active for the session it names, so outside the
  // /sir:yolo session it stays denied (here it names a session other than the caller's).
  const apply = `node "/p/sir/bin/sir.js" task amend ${id} --session yolo-other --json .sir/runs/input/amend-${id}-1.json`;
  const d = ev(dir, apply);
  assert.equal(d.decision, 'deny');
  assert.equal(d.rule, 'owner-only');
  assert.match(d.reason, /--propose/, 'the deny names the allowed way');
});

test('the gate denies task repin, with or without --accept, to every Claude session, and its reason spells out the steps', () => {
  const { dir, id } = setup();
  for (const c of [`node "/p/sir/bin/sir.js" task repin ${id} --accept`, `node /p/bin/sir.js task repin ${id} --accept --cwd ${dir}`, `node /p/bin/sir.js task repin ${id}`]) {
    for (const opts of [{}, { agentType: 'sir:implementer' }, { sessionId: 'other' }]) {
      const d = ev(dir, c, opts);
      assert.equal(d.decision, 'deny', c);
      assert.equal(d.rule, 'owner-only');
    }
    const d = ev(dir, c);
    assert.match(d.reason, /sir task amend <ID> --session \$\{CLAUDE_SESSION_ID\} --propose --json <file>/);
    assert.match(d.reason, /! node .*task repin <ID> --accept/);
  }
  // Under a valid /sir:yolo marker for this very session, repin --accept is still the owner's.
  const runs = path.join(dir, '.sir', 'runs');
  fs.writeFileSync(path.join(runs, 'yolo-marker.json'), JSON.stringify({ skill: 'yolo', initiative: 'growth', session_id: SESSION, branch: 'build/weekly', set_at: new Date().toISOString(), expires: new Date(Date.now() + 3600e3).toISOString() }));
  assert.equal(ev(dir, `node "/p/sir/bin/sir.js" task repin ${id} --accept`).decision, 'deny');
});

// --- refusals and skills --------------------------------------------------------------------------------------------

test('refusals around a pinned criterion name the file, the criterion and the command', () => {
  const { dir, id, file } = setup();
  const rel = path.relative(dir, file);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('prints events 1', 'prints events 9'));
  const pass = { results: [1, 2, 3].map((index) => ({ index, verdict: 'PASS', method: 'enumerate', evidence: 'e' })) };
  const v = cli(dir, ['verify', 'record', id, '--json', JSON.stringify(pass)]);
  assert.match(v.stdout, /AC2/);
  assert.match(v.stdout, /sir task amend .*--propose/);
  assert.match(v.stdout, /! node .*task repin/);
  // amend on a criterion that drifted from its pin: restore it (the file and the pinned text), or the owner repins.
  const r = propose(dir, id, FIX2);
  assert.notEqual(r.code, 0);
  assert.ok(msg(r).includes(rel), msg(r));
  assert.ok(msg(r).includes(CONTRACT.acceptance_criteria[1]), 'it quotes the pinned text to restore');
  assert.match(msg(r), /! node .*task repin/);
  // the task state refusal names the commands that do set the pin.
  const s = cli(dir, ['task', 'state', id, '--json', JSON.stringify({ ac_pin: null })]);
  assert.match(msg(s), /--propose/);
});

test('the skills tell a session outside /sir:yolo to propose a wrong criterion and give the owner the one command', () => {
  const doSkill = fs.readFileSync(path.join(__dirname, '..', 'skills', 'do', 'SKILL.md'), 'utf8');
  const step5 = doSkill.slice(doSkill.indexOf('## Step 5'), doSkill.indexOf('## Step 6'));
  assert.match(step5, /sir task amend <ID> --session \$\{CLAUDE_SESSION_ID\} --propose --json/);
  assert.match(step5, /owner_command/);
  assert.match(step5, /`!`/);
  assert.match(step5, /awaiting-user/);
  assert.match(step5, /Never run `sir task repin`/);
  // Build mode outside /sir:yolo stops the build with the proposal's command in the reason.
  const build = doSkill.slice(doSkill.indexOf('## Build mode'));
  assert.match(build.slice(0, build.indexOf('- **Under [/sir:yolo]')), /--propose/);
});
