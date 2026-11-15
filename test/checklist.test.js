'use strict';
// The FSAD playbook's 15-question harness checklist, as executable checks against the real
// mechanisms. `node scripts/checklist-audit.js` renders the results to docs/checklist.md.
// The goal is met when every Q passes; npm run pr-check runs them before every PR.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, hook, ROOT } = require('./helpers');
const yaml = require('../lib/yaml');
const fm = require('../lib/frontmatter');
const policy = require('../lib/policy');

const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const contract = { title: 'Add subtract', goal: 'Export subtract(a, b) from src/math.js for callers.', inputs: '`src/billing/pay.js`', acceptance_criteria: ['subtract(5, 3) returns 2'] };

function repo() {
  const dir = initRepo({ 'src/math.js': 'exports.add = (a, b) => a + b;\n', 'src/billing/pay.js': 'x' });
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'init');
  return dir;
}

test('Q1 definition of done exists before the agent starts', () => {
  const dir = repo();
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify({ ...contract, acceptance_criteria: ['works well'] })]).code, 1, 'unfalsifiable ACs rejected');
  cli(dir, ['task', 'add', '--title', 'No contract yet']);
  assert.equal(cli(dir, ['task', 'validate', 'DEMO-001']).code, 1, 'no contract → /sir:do must plan first');
  assert.match(read('skills/do/SKILL.md'), /No contract or lint errors → plan mode/);
});

test('Q2 the agent retrieves just the relevant knowledge', () => {
  const dir = repo();
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  cli(dir, ['task', 'active', 'DEMO-001']);
  cli(dir, ['lessons', 'add', '--json', JSON.stringify({ area: 'src/billing/**', lesson: 'Money is integer cents everywhere.' })]);
  cli(dir, ['lessons', 'add', '--json', JSON.stringify({ area: 'docs/**', lesson: 'Unrelated docs lesson here.' })]);
  const spine = hook('state-spine.js', { cwd: dir, source: 'startup' }).json.hookSpecificOutput.additionalContext;
  assert.match(spine, /integer cents/);
  assert.doesNotMatch(spine, /Unrelated docs lesson/);
  assert.ok(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8').split('\n').length < 100, 'CLAUDE.md is a map (<100 lines)');
  for (const s of fs.readdirSync(path.join(ROOT, 'skills')).filter((d) => !d.startsWith('_'))) {
    assert.ok(read(`skills/${s}/SKILL.md`).split('\n').length <= 400, `${s} SKILL.md stays small; detail is loaded on demand`);
  }
});

test('Q3 every tool and agent states what it promises and how it signals failure', () => {
  const returns = JSON.parse(read('schemas/returns.schema.json')).$defs;
  for (const f of fs.readdirSync(path.join(ROOT, 'agents'))) {
    const { data } = fm.split(read(`agents/${f}`));
    assert.ok(data.tools, `${f} has a tools allowlist`);
    assert.ok(returns[data.name], `${f} has a return schema`);
  }
  assert.equal(require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'scripts/gen-policy-docs.js'), '--check']).status, 0, 'policy reference generated from the registry');
  const help = require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'bin/sir.js')], { encoding: 'utf8' }).stdout;
  assert.ok(help.split('\n').filter((l) => /^ {2}\S/.test(l)).every((l) => l.trim().split(/\s{2,}/).length >= 2), 'every CLI command has help text');
  const def = yaml.parse(read('policy/default-policy.yaml'));
  assert.ok(def.rules.every((r) => r.reason && r.examples), 'every policy rule has a reason and tested examples');
});

test('Q4 a bug in this run cannot touch what users depend on', () => {
  const dir = repo();
  fs.writeFileSync(path.join(dir, '.sir/policy.yaml'), 'version: 1\nmode: enforce\nprotected_paths:\n  - { path: "src/billing/**", class: shared-write }\n');
  const ev = (toolName, toolInput) => policy.evaluate({ toolName, toolInput, cwd: dir });
  assert.equal(ev('Bash', { command: 'git push origin feat' }).decision, 'ask');
  assert.equal(ev('Bash', { command: 'npm publish' }).decision, 'ask');
  assert.equal(ev('Edit', { file_path: 'src/billing/pay.js' }).decision, 'ask');
  assert.match(read('skills/do/SKILL.md'), /EnterWorktree/, 'code changes happen in an isolated worktree');
});

test('Q5 decisions survive if the conversation vanishes', () => {
  const dir = repo();
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  cli(dir, ['task', 'active', 'DEMO-001']);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', '{"step":"implementing","note":"chose integer math"}']);
  const spine = hook('state-spine.js', { cwd: dir, source: 'compact' }).json.hookSpecificOutput.additionalContext;
  assert.match(spine, /Context was compacted/);
  assert.match(spine, /Active task: DEMO-001.*last step: implementing/);
  assert.equal(cli(dir, ['task', 'state', 'DEMO-001']).json.note, 'chose integer math');
});

test('Q6 there is proof beyond the model\'s own say-so', () => {
  const dir = repo();
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  const rec = (r) => cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify({ results: [r] })]);
  assert.match(rec({ index: 1, verdict: 'PASS', method: 'verifier+refuter', evidence: 'trust me' }).json.error, /refuter/);
  assert.match(rec({ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: '' }).json.error, /evidence/);
  assert.match(read('agents/ac-refuter.md'), /Defaults to REFUTED/);
  const ro = policy.evaluate({ toolName: 'Write', toolInput: { file_path: 'src/x.js' }, cwd: dir, agentType: 'sir:ac-verifier' });
  assert.equal(ro.decision, 'deny', 'verifiers cannot change what they judge');
});

test('Q7 anything irreversible waits for a person', () => {
  const dir = repo();
  for (const c of ['git push --force', 'git reset --hard', 'rm -rf src', 'terraform destroy', 'gh repo delete o/r', 'git commit -m x']) {
    assert.equal(policy.evaluate({ toolName: 'Bash', toolInput: { command: c }, cwd: dir }).decision, 'deny', c);
  }
  assert.equal(policy.evaluate({ toolName: 'Read', toolInput: { file_path: '.env' }, cwd: dir }).decision, 'deny');
  // The one unattended merge: /sir:yolo, which only a person can invoke; outside its run a merge through sir asks.
  assert.equal(policy.evaluate({ toolName: 'Bash', toolInput: { command: 'node /p/bin/sir.js yolo merge game' }, cwd: dir }).class, 'outward');
  for (const s of ['ship', 'fix', 'yolo']) assert.equal(fm.split(read(`skills/${s}/SKILL.md`)).data['disable-model-invocation'], true, `${s} runs only when a person invokes it`);
  // init never applies without the person's yes.
  assert.match(read('skills/init/SKILL.md'), /Never apply without the person's yes/);
});

test('Q8 there is a hard ceiling on repeats before escalation', () => {
  const cfg = JSON.parse(read('schemas/config.schema.json'));
  assert.equal(cfg.properties.verify.properties.repair_cap.maximum, 5);
  assert.match(read('skills/_shared/exhaustion-report.md'), /stop/i);
  for (const p of ['code', 'security', 'spec', 'plan']) assert.ok(yaml.parse(read(`review/profiles/${p}.yaml`)).max_passes <= 3);
  const gate = require('../hooks/bin/done-gate');
  assert.equal(gate.decide({ stop_hook_active: true, cwd: ROOT }), null, 'stop gate blocks at most once');
  assert.equal(require('../hooks/bin/return-validator').decide({ stop_hook_active: true, agent_type: 'sir:surveyor', last_assistant_message: 'x' }), null);
});

test('Q9 an interrupted run can resume', () => {
  const dir = repo();
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', '{"step":"verifying","worktree":"/tmp/x"}']);
  const s = cli(dir, ['task', 'show', 'DEMO-001']).json.run_state;
  assert.equal(s.step, 'verifying');
  assert.match(read('skills/do/SKILL.md'), /resume from `<step>`/);
  assert.ok(fs.existsSync(path.join(ROOT, 'evals/do-resume/prompt.md')), 'resume is an eval case');
});

test('Q10 six months later you can explain why a tool fired', () => {
  const dir = repo();
  hook('policy-gate.js', { cwd: dir, session_id: 's', tool_name: 'Bash', tool_input: { command: 'git push --force' } });
  const log = fs.readFileSync(path.join(dir, '.sir/runs/policy-decisions.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  const d = log.pop();
  for (const k of ['ts', 'session', 'tool', 'input', 'class', 'rule', 'decision', 'mode', 'policy_version']) assert.ok(k in d, k);
  hook('trace.js', { cwd: dir, session_id: 's', hook_event_name: 'PostToolUse', tool_name: 'Bash' });
  assert.ok(fs.readFileSync(path.join(dir, '.sir/runs/traces.jsonl'), 'utf8').includes('"tool":"Bash"'));
});

test('Q11 failure lessons get written into a test, policy, or tool description', () => {
  const dir = repo();
  fs.mkdirSync(path.join(dir, '.sir/runs'), { recursive: true });
  const line = (rule) => JSON.stringify({ ts: new Date().toISOString(), rule, decision: 'deny', would_decision: 'deny', input: 'git push --force' });
  fs.writeFileSync(path.join(dir, '.sir/runs/policy-decisions.jsonl'), [line('git-push-force'), line('git-push-force')].join('\n') + '\n');
  const s = cli(dir, ['retro', 'signals']).json.signals;
  assert.equal(s[0].class, 'unsafe-action');
  assert.match(s[0].target, /policy/);
  assert.match(read('skills/retro/SKILL.md'), /Never add a lesson, rule, or test the user did not approve/);
});

test('Q12 there is a way back if the result is wrong', () => {
  const r = JSON.parse(read('schemas/receipt.schema.json'));
  assert.ok(r.required.includes('rollback_point'));
  assert.ok(r.properties.rollback_point.required.includes('base_commit'));
  assert.match(read('skills/do/SKILL.md'), /Never push, stash, or merge/);
  assert.match(read('lib/fix.js'), /revert\(\)/, 'fix reverts what it created on failure');
});

test('Q13 fan-out follows an explicit graph with joins and single-writer state', () => {
  for (const s of ['review', 'fix']) assert.match(read(`skills/${s}/SKILL.md`), /in (a single|one) message/i, `${s} fans out in one message`);
  // /sir:do runs one task at a time; its only fan-out is AC verification, which goes through the shared procedure.
  assert.match(read('skills/do/SKILL.md'), /\]\(\.\.\/_shared\/ac-verification\.md\)/, 'do fans out through the shared AC verification procedure');
  assert.match(read('skills/_shared/ac-verification.md'), /all in a single message/i);
  assert.match(read('skills/_shared/conventions.md'), /Only the orchestrating session writes shared files/);
  const hooks = JSON.parse(read('hooks/hooks.json')).hooks;
  assert.ok(hooks.SubagentStop[0].hooks.some((h) => h.command.includes('sir-hook.js" subagent-stop')));
  assert.ok(require('../hooks/bin/sir-hook').HANDLERS['subagent-stop'].includes('./return-validator'), 'joins validate structured returns');
});

test('Q14 retried side effects are idempotent', () => {
  const dir = repo();
  const before = fs.readFileSync(path.join(dir, '.sir/config.yaml'), 'utf8');
  const again = cli(dir, ['init', 'apply', '--json', '{"prefix":"OTHER"}']).json;
  assert.equal(again.created.length, 0);
  assert.equal(fs.readFileSync(path.join(dir, '.sir/config.yaml'), 'utf8'), before);
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]).code, 1, 'duplicate task refused');
  assert.match(read('lib/plan.js'), /if \(t\.imported_as\) continue;/, 'plan import skips imported tasks');
  assert.match(read('lib/ship.js'), /already merged/, 'ship skips merged branches');
  const journal = require('../lib/journal');
  const runs = path.join(dir, '.sir/runs');
  let calls = 0;
  journal.once(runs, 'ship-pr:task/x', 'ship-pr', () => ({ ok: true, url: 'u', n: ++calls }));
  assert.equal(journal.once(runs, 'ship-pr:task/x', 'ship-pr', () => ({ ok: true, n: ++calls })).replayed, true, 'journaled side effects replay');
  assert.equal(calls, 1);
});

test('Q15 there is a crash checkpoint to resume from', () => {
  const dir = repo();
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  for (const step of ['surveying', 'implementing', 'verifying']) cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step })]);
  const s = cli(dir, ['task', 'state', 'DEMO-001']).json;
  assert.deepEqual(s.history.map((h) => h.step), ['surveying', 'implementing', 'verifying']);
  assert.match(read('skills/do/SKILL.md'), /Checkpoint after every step/);
});
