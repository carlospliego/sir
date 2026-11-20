'use strict';
// GAPS.md and the /gaps development skill: the score is computed from the gap table, never typed by hand.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const gaps = require('../scripts/gaps.js');

const ROOT = path.join(__dirname, '..');

const doc = (rows, scoreBlock = '', history = '') => `# Gaps

## Score
<!-- gaps:score:start -->
${scoreBlock}
<!-- gaps:score:end -->

## Gaps
| ID | Gap | Severity | Status | Done when |
|---|---|---|---|---|
${rows.join('\n')}

## Plan
${rows.map((r) => `### ${r.split('|')[1].trim()} — x\nFix.`).join('\n\n')}

## Evidence
<!-- gaps:evidence:start -->
<!-- gaps:evidence:end -->

## History
<!-- gaps:history:start -->
${history}
<!-- gaps:history:end -->
`;

const ROWS = [
  '| G1 | Verifier never fails | high | open | a seeded bug is FAILed |',
  '| G2 | No A/B evals | medium | partial | delta reported |',
  '| G3 | Docs drift | low | fixed | drift check in lint |',
];

test('score weighs severity and status: high 3, medium 2, low 1; open 1, partial 0.5, fixed 0', () => {
  const { gaps: g, errors } = gaps.parseGaps(doc(ROWS));
  assert.deepEqual(errors, []);
  const s = gaps.score(g);
  // debt = 3*1 + 2*0.5 + 1*0 = 4 of 6 → 33
  assert.equal(s.debt, 4);
  assert.equal(s.total, 6);
  assert.equal(s.score, 33);
  assert.deepEqual([s.open, s.partial, s.fixed], [1, 1, 1]);
});

test('fixing a gap raises the score; a new open gap lowers it', () => {
  const base = gaps.score(gaps.parseGaps(doc(ROWS)).gaps).score;
  const fixed = gaps.score(gaps.parseGaps(doc([ROWS[0].replace('open', 'fixed'), ROWS[1], ROWS[2]])).gaps).score;
  const worse = gaps.score(gaps.parseGaps(doc([...ROWS, '| G4 | New | high | open | x |'])).gaps).score;
  assert.ok(fixed > base, `${fixed} > ${base}`);
  assert.ok(worse < base, `${worse} < ${base}`);
});

test('malformed rows are reported: unknown severity or status, duplicate id, no done-when, no plan entry', () => {
  const bad = doc(['| G1 | A | huge | open | x |', '| G1 | B | low | maybe | x |', '| G2 | C | low | open | |']);
  const { errors } = gaps.parseGaps(bad.replace('### G2 — x', ''));
  const all = errors.join('\n');
  assert.match(all, /G1: severity "huge"/);
  assert.match(all, /G1: duplicate id/);
  assert.match(all, /status "maybe"/);
  assert.match(all, /G2: no "done when"/);
  assert.match(all, /G2: no "### G2 — …" plan entry/);
});

test('check fails on a stale score block and passes after applyScore', () => {
  const stale = doc(ROWS, '**Score: 99/100** · open 0 · partial 0 · fixed 3 · weighted debt 0 of 6');
  assert.match(gaps.check(stale).join('\n'), /score block is stale/);
  const { text } = gaps.applyScore(stale, { date: '2026-11-07', note: 'first' });
  assert.deepEqual(gaps.check(text), []);
  assert.match(text, /\| 2026-11-07 \| 33 \| 1 \| 1 \| 1 \| first \|/);
});

test('scoring twice on one date replaces that History row; earlier dates are kept in order', () => {
  let { text } = gaps.applyScore(doc(ROWS), { date: '2026-11-07', note: 'a' });
  ({ text } = gaps.applyScore(text, { date: '2026-11-07', note: 'b' }));
  ({ text } = gaps.applyScore(text, { date: '2026-11-01', note: 'older' }));
  const rows = text.split('\n').filter((l) => /^\| 2026-/.test(l));
  assert.deepEqual(rows.map((r) => r.split('|')[1].trim()), ['2026-11-01', '2026-11-07']);
  assert.match(rows[1], /\| b \|$/);
});

test('verdicts counts non-PASS, refuted and re-verified tasks from .acs.json records', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sir-gaps-'));
  fs.mkdirSync(path.join(dir, 'work', 'done'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work', 'done', 'T-1.acs.json'), JSON.stringify({ runs: [
    { results: [{ verdict: 'FAIL' }, { verdict: 'PASS', refuter: 'refuted' }] },
    { results: [{ verdict: 'PASS', refuter: 'confirmed' }, { verdict: 'PASS', refuter: 'confirmed' }] },
  ] }));
  assert.deepEqual(gaps.verdicts(dir), { tasks: 1, verdicts: 4, non_pass: 1, refuted: 1, reverified_tasks: 1 });
});

test('discoverRepos lists only sibling repos with sir config and real sir activity', () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'sir-gaps-parent-'));
  const mk = (name, files) => {
    for (const [rel, body] of Object.entries(files)) {
      const p = path.join(parent, name, rel);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, body);
    }
  };
  mk('self', { '.sir/config.yaml': 'x', 'work/done/A.acs.json': '{"runs":[]}' });
  mk('with-verdicts', { '.sir/config.yaml': 'x', 'work/tasks/B.acs.json': '{"runs":[]}' });
  mk('with-traces', { '.sir/config.yaml': 'x', '.sir/runs/traces.jsonl': '{"e":1}\n' });
  mk('init-only', { '.sir/config.yaml': 'x', '.sir/runs/traces.jsonl': '' });
  mk('stray-sir', { '.sir/runs/traces.jsonl': '{"e":1}\n', 'work/done/C.acs.json': '{"runs":[]}' });
  mk('plain', { 'README.md': 'x' });
  const found = gaps.discoverRepos({ parent, root: path.join(parent, 'self') }).map((r) => r.repo);
  assert.deepEqual(found, ['with-traces', 'with-verdicts']);
});

test('evidence reads only this repo unless repos are named explicitly', () => {
  assert.deepEqual(gaps.resolveRepos({}), [ROOT]);
  assert.deepEqual(gaps.resolveRepos({ repos: '/a,/b' }), [ROOT, '/a', '/b']);
});

test('the repo GAPS.md is well-formed and its score is current', () => {
  assert.deepEqual(gaps.check(fs.readFileSync(path.join(ROOT, 'GAPS.md'), 'utf8')), []);
});

test('the /gaps skill is a project skill (not shipped), user-invoked, guarded to the sir repo, and scores via the script', () => {
  const file = path.join(ROOT, '.claude', 'skills', 'gaps', 'SKILL.md');
  assert.ok(fs.existsSync(file), '.claude/skills/gaps/SKILL.md exists');
  assert.ok(!fs.existsSync(path.join(ROOT, 'skills', 'gaps')), 'not in the shipped skills/ directory');
  const s = fs.readFileSync(file, 'utf8');
  assert.match(s, /^---\nname: gaps\n/);
  assert.match(s, /disable-model-invocation: true/);
  assert.match(s, /\.claude-plugin\/plugin\.json/, 'checks it runs in the sir repo');
  assert.match(s, /node scripts\/gaps\.js evidence --write/);
  assert.match(s, /node scripts\/gaps\.js score/);
  assert.match(s, /never type the score/i);
});

test('the /gaps skill states it writes GAPS.md and asks before reading any repo outside this one', () => {
  const s = fs.readFileSync(path.join(ROOT, '.claude', 'skills', 'gaps', 'SKILL.md'), 'utf8');
  assert.match(s, /node scripts\/gaps\.js discover/);
  assert.match(s, /AskUserQuestion/);
  assert.match(s, /ask before reading/i);
  assert.match(s, /will write to `GAPS\.md`/);
  assert.match(s, /--repos/);
});

test('gaps denials: logged denials are replayed against today\'s gate and counted by root cause, not rule label', () => {
  const { initRepo } = require('./helpers');
  const dir = initRepo({ 'src/a.js': '' });
  const row = (input, agent_type = null) => JSON.stringify({ tool: 'Bash', input, agent_type, decision: 'deny', class: 'destructive', rule: 'rm-recursive' });
  fs.mkdirSync(path.join(dir, '.sir/runs'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.sir/runs/policy-decisions.jsonl'), [
    row('S=$(cat dir.txt); rm -rf $S; mkdir -p $S'), // filed as rm-recursive; the cause is the variable
    row('S=/private/tmp/x/s; rm -rf $S; mkdir -p $S'), // a literal path the gate resolves now (B1)
    row("sed -i 's/a/b/' src/a.js", 'sir:ac-refuter'), // a read-only agent editing the repo
    row('git reset --hard main'), // a real destructive action
    row('npm test > /tmp/out.txt', 'sir:ac-verifier'), // temp scratch: allowed today
    JSON.stringify({ tool: 'Bash', input: 'ls', decision: 'allow' }),
  ].join('\n') + '\n');
  const r = gaps.denials(dir);
  assert.equal(r.decisions, 6);
  assert.equal(r.denied, 5);
  assert.deepEqual(r.by_cause, { 'unresolved-variable': 1, 'mutation-in-repo': 1, 'destructive:git-discard': 1, 'passes-now': 2 });
});

test('gaps denials: the rotated log (policy-decisions.jsonl.1) is counted too', () => {
  // project A, 2026-11-09: the log rotated at about 5 MB, and the report saw 1,546 of 13,538 decisions.
  const { initRepo } = require('./helpers');
  const dir = initRepo({ 'src/a.js': '' });
  const runs = path.join(dir, '.sir/runs');
  fs.mkdirSync(runs, { recursive: true });
  const deny = JSON.stringify({ tool: 'Bash', input: 'git reset --hard main', agent_type: null, decision: 'deny', class: 'destructive', rule: 'git-discard' });
  const allow = JSON.stringify({ tool: 'Bash', input: 'ls', decision: 'allow' });
  fs.writeFileSync(path.join(runs, 'policy-decisions.jsonl.1'), [deny, allow, allow].join('\n') + '\n');
  fs.writeFileSync(path.join(runs, 'policy-decisions.jsonl'), [deny, allow].join('\n') + '\n');
  const r = gaps.denials(dir);
  assert.equal(r.decisions, 5);
  assert.equal(r.denied, 2);
  assert.deepEqual(r.by_cause, { 'destructive:git-discard': 2 });
});
