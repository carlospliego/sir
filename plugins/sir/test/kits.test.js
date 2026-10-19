'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const kits = require('../lib/kits');
const task = require('../lib/task');
const policy = require('../lib/policy');
const yaml = require('../lib/yaml');
const { initRepo, cli, git, hook, tmpdir, ROOT } = require('./helpers');

// Edit .sir/config.yaml the way a human would (there is deliberately no "config set" command).
function setConfig(dir, key, value) {
  const f = path.join(dir, '.sir', 'config.yaml');
  const c = yaml.parse(fs.readFileSync(f, 'utf8'));
  const parts = key.split('.');
  let o = c;
  for (const p of parts.slice(0, -1)) o = o[p] = o[p] || {};
  o[parts[parts.length - 1]] = value;
  fs.writeFileSync(f, yaml.stringify(c));
}

// A toy, non-software kit: proves the core runs on data alone.
function notesKit(dir, extra = '') {
  const k = path.join(dir, 'notes-kit');
  fs.mkdirSync(path.join(k, 'review', 'profiles'), { recursive: true });
  fs.mkdirSync(path.join(k, 'review', 'specialists', 'notes'), { recursive: true });
  fs.mkdirSync(path.join(k, 'briefs'), { recursive: true });
  fs.writeFileSync(path.join(k, 'briefs', 'index.md'), '# Update the index\n');
  fs.writeFileSync(path.join(k, 'review', 'profiles', 'notes.yaml'), 'id: notes\ntitle: Notes review\ndocuments: true\nspecialists:\n  - { id: clarity, title: Clarity, categories: [unclear], proof: "the sentence quoted" }\n');
  fs.writeFileSync(path.join(k, 'review', 'specialists', 'notes', 'clarity.md'), '# Clarity\n');
  fs.writeFileSync(path.join(k, 'kit.yaml'), `id: notes
title: Notes
version: 1
prefix: NT
producer: { agent: notes:writer, isolation: branch, branch: notes/draft, scope_command: "echo '{\\"writes\\": [\\"notes/{task}.md\\"]}'" }
agents:
  confined:
    notes:writer: ["{scope}"]
    notes:indexer: ["notes/index.md"]
vocabulary:
  anchors: [heading, section]
checks:
  words: "node -e \\"process.exit(require('fs').existsSync('notes/{task}.md') ? 0 : 1)\\""
gates:
  task:
    checks: [words]
    verify: true
    review: notes
    steps:
      - { id: index, agent: notes:indexer, brief: briefs/index.md }
    checkpoint: ["notes/**", "work/**", "archive/**"]
policy:
  protected_paths:
    - { path: "notes/charter.md", class: protected, reads: false, reason: "The charter is the owner's" }
spine:
  command: "echo 'Notes: 3 drafted'"
  commands: "Commands: /notes:write"
${extra}`);
  return k;
}

test('the bundled software kit validates and is the default', () => {
  assert.deepEqual(kits.builtinIds(), ['software']);
  const k = kits.load(null, 'software');
  assert.equal(k.source, 'builtin');
  assert.equal(kits.gate(k, 'task').checks, 'all');
  assert.equal(kits.producer(k).isolation, 'worktree');
  const dir = initRepo();
  assert.equal(cli(dir, ['kit', 'show']).json.id, 'software');
  assert.deepEqual(cli(dir, ['kit', 'show']).json.review_profiles.sort(), ['code', 'plan', 'security', 'spec']);
});

test('kit add vendors a kit into .sir/kits/; config kit: selects it; invalid kits are rejected', () => {
  const dir = initRepo();
  const src = notesKit(tmpdir());
  const a = cli(dir, ['kit', 'add', src]).json;
  assert.equal(a.added, 'notes');
  assert.ok(fs.existsSync(path.join(dir, '.sir/kits/notes/kit.yaml')));
  assert.match(cli(dir, ['kit', 'add', src]).json.error, /already in this repo/);
  assert.equal(cli(dir, ['kit', 'add', src, '--replace']).json.added, 'notes');
  setConfig(dir, 'kit', 'notes');
  const show = cli(dir, ['kit', 'show']).json;
  assert.equal(show.id, 'notes');
  assert.equal(show.source, 'repo');
  assert.deepEqual(show.gates.task.checks, ['words']);
  assert.ok(show.gates.task.steps[0].brief.endsWith(path.join('.sir', 'kits', 'notes', 'briefs', 'index.md')));
  const bad = notesKit(tmpdir(), 'unknown_key: 1\n');
  assert.match(cli(dir, ['kit', 'add', bad, '--replace']).json.error, /unknown_key|additional/);
  const noBrief = notesKit(tmpdir());
  fs.rmSync(path.join(noBrief, 'briefs', 'index.md'));
  assert.match(cli(dir, ['kit', 'add', noBrief, '--replace']).json.error, /brief briefs\/index\.md not found/);
});

test('AC lint vocabulary comes from the kit', () => {
  const ac = (text) => ({ id: 'X-001', title: 't', goal: 'g', inputs: null, constraints: null, plan: 'p', depends_on: [], verified_on: null, acceptance_criteria: [{ index: 1, text, checked: false, enumerate: null }] });
  const vague = 'the section reads clean and good';
  assert.equal(task.lint(ac(vague), { vocabulary: { anchors: [] } }).warnings.length, 1);
  assert.equal(task.lint(ac(vague), { vocabulary: { anchors: ['section'] } }).warnings.length, 0);
  // Software anchors are no longer hardcoded in the core.
  assert.equal(task.lint(ac('it returns nice output'), { vocabulary: { anchors: [] } }).warnings.length, 1);
  assert.equal(task.lint(ac('it returns nice output'), { vocabulary: kits.load(null, 'software').vocabulary }).warnings.length, 0);
});

test('checks: open-ended names from the kit, {task} substitution, gate checks for "all"', () => {
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir())]);
  setConfig(dir, 'kit', 'notes');
  setConfig(dir, 'checks.words', "node -e \"process.exit(require('fs').existsSync('notes/{task}.md') ? 0 : 1)\"");
  assert.match(cli(dir, ['checks', 'run', 'words']).json.results[0].error, /needs a task/);
  assert.equal(cli(dir, ['checks', 'run', 'words', '--task', 'NT-001']).json.results[0].result, 'fail');
  fs.mkdirSync(path.join(dir, 'notes'));
  fs.writeFileSync(path.join(dir, 'notes', 'NT-001.md'), '# x\n');
  const all = cli(dir, ['checks', 'run', 'all', '--task', 'NT-001']).json;
  assert.deepEqual(all.results.map((r) => [r.name, r.result]), [['words', 'pass']]);
  assert.match(cli(dir, ['checks', 'run', 'nope']).json.results[0].error, /unknown check/);
});

test('trivial-change rule comes from the kit: software keeps the doc rule, null means never trivial', () => {
  const verify = require('../lib/verify');
  const sw = kits.trivialRule(kits.load(null, 'software'));
  assert.equal(verify.trivialPredicate({ files: ['README.md'], added: 2, removed: 0 }, { rule: sw }), true);
  assert.equal(verify.trivialPredicate({ files: ['src/a.js'], added: 2, removed: 0 }, { rule: sw }), false);
  assert.equal(verify.trivialPredicate({ files: ['README.md'], added: 2, removed: 0 }, { rule: null }), false);
});

test('review profiles and specialists come from the active kit', () => {
  const review = require('../lib/review');
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir())]);
  setConfig(dir, 'kit', 'notes');
  const ctx = require('../lib/work').context(dir);
  assert.deepEqual(review.listProfiles(ctx.kit), ['notes']);
  const p = review.loadProfile('notes', ctx.kit);
  assert.ok(fs.existsSync(p.specialists[0].brief));
  assert.throws(() => review.loadProfile('code', ctx.kit), /unknown review profile "code"/);
});

test('spine: kit command output and commands line; software spine unchanged', () => {
  const dir = initRepo();
  assert.match(require('../lib/spine').build(dir), /Commands: \/sir:task/);
  cli(dir, ['kit', 'add', notesKit(tmpdir())]);
  setConfig(dir, 'kit', 'notes');
  const s = require('../lib/spine').build(dir);
  assert.match(s, /^Notes: 3 drafted$/m);
  assert.match(s, /Commands: \/notes:write/);
  assert.doesNotMatch(s, /\/sir:retro/);
});

test('policy: kit protected paths deny writes; confined agents are held to their scope', () => {
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir())]);
  setConfig(dir, 'kit', 'notes');
  const ev = (toolName, toolInput, agentType) => policy.evaluate({ toolName, toolInput, cwd: dir, agentType });
  assert.equal(ev('Edit', { file_path: path.join(dir, 'notes/charter.md') }).decision, 'deny');
  assert.equal(ev('Read', { file_path: path.join(dir, 'notes/charter.md') }).decision, 'none');
  // The producer may write only the active task's scope.
  cli(dir, ['task', 'add', '--title', 'First note']);
  cli(dir, ['task', 'active', 'DEMO-001']);
  assert.deepEqual(cli(dir, ['kit', 'scope', 'DEMO-001']).json.writes, ['notes/DEMO-001.md']);
  assert.equal(ev('Write', { file_path: path.join(dir, 'notes/DEMO-001.md') }, 'notes:writer').decision, 'none');
  const other = ev('Write', { file_path: path.join(dir, 'notes/DEMO-002.md') }, 'notes:writer');
  assert.equal(other.decision, 'deny');
  assert.match(other.reason, /may only write notes\/DEMO-001\.md/);
  assert.equal(ev('Write', { file_path: path.join(dir, 'notes/index.md') }, 'notes:indexer').decision, 'none');
  assert.equal(ev('Write', { file_path: path.join(dir, 'notes/DEMO-001.md') }, 'notes:indexer').decision, 'deny');
  // No active task scope → the producer cannot write at all.
  cli(dir, ['task', 'active', '--clear']);
  assert.equal(ev('Write', { file_path: path.join(dir, 'notes/DEMO-001.md') }, 'notes:writer').decision, 'deny');
});

test('git work-branch and checkpoint: never on the default branch; commits only the gate paths', () => {
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir())]);
  setConfig(dir, 'kit', 'notes');
  fs.mkdirSync(path.join(dir, 'notes'));
  fs.writeFileSync(path.join(dir, 'notes', 'NT-001.md'), '# one\n');
  fs.writeFileSync(path.join(dir, 'scratch.txt'), 'not part of the gate\n');
  assert.match(cli(dir, ['git', 'checkpoint', 'NT-001']).json.error, /default branch/);
  const wb = cli(dir, ['git', 'work-branch']).json;
  assert.equal(wb.branch, 'notes/draft');
  assert.equal(wb.created, true);
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'notes/draft');
  assert.equal(cli(dir, ['git', 'work-branch']).json.created, false);
  const c = cli(dir, ['git', 'checkpoint', 'NT-001', '--message', 'note drafted']).json;
  assert.equal(c.committed, true);
  const files = git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean);
  assert.ok(files.every((f) => f.startsWith('notes/') || f.startsWith('work/')), files.join(', '));
  assert.ok(files.includes('notes/NT-001.md') && !files.includes('scratch.txt'));
  assert.match(git(dir, 'log', '-1', '--format=%s'), /^checkpoint\(NT-001\): note drafted$/);
  assert.equal(cli(dir, ['git', 'checkpoint', 'NT-001']).json.committed, false, 'nothing new → no empty commit');
});

test('session start writes .sir/runs/env.json so kit plugins can find the core CLI', () => {
  const dir = initRepo();
  hook('sir-hook.js', { hook_event_name: 'SessionStart', source: 'startup', cwd: dir, session_id: 's1' });
  const env = JSON.parse(fs.readFileSync(path.join(dir, '.sir/runs/env.json'), 'utf8'));
  assert.equal(env.sir_cli, path.join(ROOT, 'bin', 'sir.js'));
  assert.equal(env.version, JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8')).version);
});

test('task claim refuses a task whose dependencies are not done', () => {
  const dir = initRepo();
  const c = { goal: 'Do the first thing well.', plan: 'Do it', acceptance_criteria: ['`node -e 0` exits 0'] };
  cli(dir, ['task', 'add', '--json', JSON.stringify({ ...c, title: 'First thing' })]);
  cli(dir, ['task', 'add', '--json', JSON.stringify({ ...c, title: 'Second thing', depends_on: ['DEMO-001'] })]);
  const r = cli(dir, ['task', 'claim', 'DEMO-002', '--session', 's1']);
  assert.equal(r.code, 1);
  assert.deepEqual(r.json.blocked_by, ['DEMO-001']);
  cli(dir, ['task', 'done', 'DEMO-001']);
  assert.equal(cli(dir, ['task', 'claim', 'DEMO-002', '--session', 's1']).json.ok, true);
});

test('done-gate: a kit loop mid-run blocks Stop; idle steps, stale state, stop_hook_active and no loop do not', () => {
  const doneGate = require('../hooks/bin/done-gate');
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir(), 'loop:\n  state_file: .sir/runs/notes/loop.json\n  idle_steps: [stopped, done]\n  resume: "run /notes:write"\n')]);
  setConfig(dir, 'kit', 'notes');
  const stateFile = path.join(dir, '.sir/runs/notes/loop.json');
  const setLoop = (o) => { fs.mkdirSync(path.dirname(stateFile), { recursive: true }); fs.writeFileSync(stateFile, JSON.stringify(o)); };
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's1' }), null, 'no loop state yet');
  setLoop({ step: 'final-gate', chapter: 3, updated: new Date().toISOString() });
  const d = doneGate.decide({ cwd: dir, session_id: 's1' });
  assert.equal(d.decision, 'block');
  assert.match(d.reason, /mid-run at step "final-gate" \(chapter 3\)/);
  assert.match(d.reason, /run \/notes:write/);
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's1', stop_hook_active: true }), null, 'blocks once');
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's1' }, Date.now() + 13 * 3600e3), null, 'stale loop');
  setLoop({ step: 'stopped', updated: new Date().toISOString() });
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's1' }), null, 'idle step');
  const plain = initRepo();
  fs.mkdirSync(path.join(plain, '.sir/runs/notes'), { recursive: true });
  fs.writeFileSync(path.join(plain, '.sir/runs/notes/loop.json'), JSON.stringify({ step: 'final-gate' }));
  assert.equal(doneGate.decide({ cwd: plain, session_id: 's1' }), null, 'software kit has no loop');
});

test('review roster_command: repo-generated specialists with their own model; bad rosters are refused', () => {
  const review = require('../lib/review');
  const dir = initRepo();
  const k = notesKit(tmpdir());
  fs.writeFileSync(path.join(k, 'review', 'profiles', 'panel.yaml'), 'id: panel\ntitle: Panel\ndocuments: true\nroster_command: "cat panel/roster.json"\n');
  cli(dir, ['kit', 'add', k]);
  setConfig(dir, 'kit', 'notes');
  fs.mkdirSync(path.join(dir, 'panel'));
  fs.writeFileSync(path.join(dir, 'panel', 'editor.md'), '# Editor\n');
  const roster = (list) => fs.writeFileSync(path.join(dir, 'panel', 'roster.json'), JSON.stringify(list));
  roster([{ id: 'editor', title: 'Editor', brief: 'panel/editor.md', model: 'opus', chunk_size: 2, agent: 'sir:review-specialist' }]);
  const r = cli(dir, ['review', 'init', 'panel', '--paths', 'panel/']).json;
  assert.equal(r.specialists.length, 1);
  assert.equal(r.specialists[0].model, 'opus');
  assert.equal(r.specialists[0].chunk_size, 2);
  assert.ok(fs.existsSync(r.specialists[0].brief));
  roster([{ id: 'editor', title: 'Editor', brief: 'panel/missing.md' }]);
  assert.match(cli(dir, ['review', 'init', 'panel', '--paths', 'panel/']).json.error, /brief panel\/missing\.md not found/);
  roster({ not: 'a list' });
  assert.match(cli(dir, ['review', 'init', 'panel', '--paths', 'panel/']).json.error, /JSON array/);
  roster([]);
  assert.match(cli(dir, ['review', 'init', 'panel', '--paths', 'panel/']).json.error, /no specialists/);
  const fixed = review.loadProfile('notes', require('../lib/work').context(dir).kit);
  assert.equal(fixed.specialists[0].model, undefined, 'fixed profiles unchanged');
});

test('git work-branch --name: a named branch per unit of work, never the default branch', () => {
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir())]);
  setConfig(dir, 'kit', 'notes');
  assert.equal(cli(dir, ['git', 'work-branch', '--name', 'notes/alpha']).json.branch, 'notes/alpha');
  const b = cli(dir, ['git', 'work-branch', '--name', 'notes/beta']).json;
  assert.equal(b.branch, 'notes/beta');
  assert.equal(b.created, true, 'moves from one work branch to another');
  assert.equal(cli(dir, ['git', 'work-branch', '--name', 'notes/beta']).json.switched, false);
  assert.equal(cli(dir, ['git', 'work-branch']).json.branch, 'notes/beta', 'no name: stays on the current work branch');
  assert.match(cli(dir, ['git', 'work-branch', '--name', 'main']).json.error, /default branch/);
  assert.match(cli(dir, ['git', 'work-branch', '--name', 'bad name;rm']).json.error, /invalid branch name/);
});

test('chunked specialists: chunks fill a share of the context window, capped by files; the plan is frozen once the pass starts', () => {
  const dir = initRepo();
  const k = notesKit(tmpdir());
  fs.writeFileSync(path.join(k, 'review', 'profiles', 'reader.yaml'), 'id: reader\ntitle: Reader\ndocuments: true\nspecialists:\n  - { id: inorder, title: In order, agent: sir:review-specialist, chunk_size: 4, categories: [x], proof: q }\n');
  fs.mkdirSync(path.join(k, 'review', 'specialists', 'reader'), { recursive: true });
  fs.writeFileSync(path.join(k, 'review', 'specialists', 'reader', 'inorder.md'), '# In order\n');
  cli(dir, ['kit', 'add', k]);
  setConfig(dir, 'kit', 'notes');
  // 10,000-token window × 0.05 = a 500-token (~2,000-byte) budget per chunk.
  setConfig(dir, 'context.window_tokens', 10000);
  setConfig(dir, 'context.chunk_share', 0.05);
  fs.mkdirSync(path.join(dir, 'docs'));
  const put = (n, bytes) => fs.writeFileSync(path.join(dir, 'docs', `${n}.md`), 'x'.repeat(bytes));
  put('a', 1500); put('b', 400); put('c', 3000); put('d', 100); put('e', 100);
  const run = cli(dir, ['review', 'init', 'reader', '--paths', 'docs/']).json;
  const ch = () => cli(dir, ['review', 'chunks', 'reader', run.run_id, 'inorder']).json;
  const first = ch();
  assert.equal(first.budget_tokens, 500);
  assert.deepEqual(first.chunks, [['docs/a.md', 'docs/b.md'], ['docs/c.md'], ['docs/d.md', 'docs/e.md']], 'packed in order; an oversized file is its own chunk');
  assert.equal(first.next.approx_tokens, 475);
  // A revision that grows a file mid-pass does not move the boundaries.
  put('a', 5000);
  assert.deepEqual(ch().chunks, first.chunks);
  // chunk_max_files caps every chunked specialist (e.g. to exercise handoffs on a short book).
  setConfig(dir, 'context.chunk_max_files', 1);
  const run2 = cli(dir, ['review', 'init', 'reader', '--paths', 'docs/']).json;
  assert.equal(run2.specialists[0].chunk_size, 1);
  assert.equal(cli(dir, ['review', 'chunks', 'reader', run2.run_id, 'inorder']).json.chunks.length, 5);
});

test('policy: while a kit loop runs, the orchestrating session writes only the loop\'s orchestrator_writes (inline scripts count); agents and an idle loop are unaffected', () => {
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir(), 'loop:\n  state_file: .sir/runs/notes/loop.json\n  idle_steps: [stopped, done]\n  orchestrator_writes: [".sir/**"]\n')]);
  setConfig(dir, 'kit', 'notes');
  const stateFile = path.join(dir, '.sir/runs/notes/loop.json');
  const setLoop = (o) => { fs.mkdirSync(path.dirname(stateFile), { recursive: true }); fs.writeFileSync(stateFile, JSON.stringify(o)); };
  const bash = (command, agentType) => policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: dir, agentType });
  const edit = (rel, agentType) => policy.evaluate({ toolName: 'Edit', toolInput: { file_path: path.join(dir, rel) }, cwd: dir, agentType });
  assert.equal(edit('notes/outline.yaml').decision, 'none', 'no loop state: the session edits freely');
  setLoop({ step: 'chapter', chapter: 4 });
  const e = edit('notes/outline.yaml');
  assert.equal(e.decision, 'deny');
  assert.match(e.reason, /loop is running.*only \.sir\/\*\*.*hand it to the unit/);
  assert.equal(bash("sed -i '' 's/14/21/' notes/outline.yaml").decision, 'deny');
  assert.equal(bash('rm work/tasks/DEMO-013.md').decision, 'deny');
  assert.equal(bash("python3 - <<'EOF'\nopen('notes/outline.yaml','w').write('x')\nEOF").decision, 'deny', 'an inline script can write anything');
  assert.equal(bash('node -e "require(\'fs\').writeFileSync(\'x\',\'y\')"').decision, 'deny');
  assert.equal(bash('node .sir/kits/notes/bin/notes.js loop set --json "{}"').decision, 'none', 'the kit CLI (a script file) still runs');
  assert.equal(bash('cat notes/outline.yaml | head -3').decision, 'none', 'reads are fine');
  assert.equal(edit('.sir/runs/notes/loop.json').decision, 'none');
  assert.equal(edit('notes/outline.yaml', 'sir:fix-author').decision, 'deny', 'an agent keeps its own confinement');
  setLoop({ step: 'done' });
  assert.equal(edit('notes/outline.yaml').decision, 'none', 'idle loop: free again');
});

// A stub `claude` for driving a kit loop headlessly: each call appends its argv to calls.jsonl, then
// plays the next scripted session (write the loop state, print a stream-json result).
function stubClaude(dir, script) {
  const bin = path.join(tmpdir(), 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'script.json'), JSON.stringify(script));
  fs.writeFileSync(path.join(bin, 'claude'), `#!/usr/bin/env node
const fs = require('fs'); const path = require('path');
const calls = path.join(__dirname, 'calls.jsonl');
fs.appendFileSync(calls, JSON.stringify(process.argv.slice(2)) + '\\n');
fs.appendFileSync(path.join(__dirname, 'env.txt'), (process.env.SIR_AUTORUN || '-') + '\\n');
const n = fs.readFileSync(calls, 'utf8').trim().split('\\n').length;
const s = require('./script.json')[n - 1] || { result: 'no more script' };
if (s.step) { fs.mkdirSync(path.dirname(${JSON.stringify(path.join(dir, '.sir/runs/notes/loop.json'))}), { recursive: true }); fs.writeFileSync(${JSON.stringify(path.join(dir, '.sir/runs/notes/loop.json'))}, JSON.stringify({ step: s.step })); }
console.log(JSON.stringify({ type: 'system', subtype: 'init', session_id: 'aaaaaaaa-0000-0000-0000-000000000001' }));
console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: !!s.limit, result: s.result || 'ok', session_id: 'aaaaaaaa-0000-0000-0000-000000000001' }));
`, { mode: 0o755 });
  return bin;
}

test('loop run: drives a kit loop headlessly through a usage limit (waits, resumes the same session) and a stop mid-loop (compacts, resumes) until it is idle', () => {
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir(), 'loop:\n  state_file: .sir/runs/notes/loop.json\n  idle_steps: [stopped, done]\n  command: /notes:write\n  resume: "continue /notes:write from its loop state"\n')]);
  setConfig(dir, 'kit', 'notes');
  const bin = stubClaude(dir, [
    { step: 'chapter', limit: true, result: "You've hit your session limit · resets 4:40pm (America/Denver)" },
    { step: 'chapter', result: 'Chapter 2 passed; continuing.' },
    { result: 'Compacted.' },
    { step: 'done', result: 'The book is finished.' },
  ]);
  const r = cli(dir, ['loop', 'run', '--', '--book', 'salt-road'], undefined, { PATH: `${bin}:${process.env.PATH}`, SIR_LOOP_WAIT_MS: '10' });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.status, 'done');
  assert.equal(r.json.step, 'done');
  assert.equal(r.json.waits, 1);
  assert.equal(r.json.resumes, 1);
  const calls = fs.readFileSync(path.join(bin, 'calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const prompt = (c) => c[c.indexOf('-p') + 1];
  assert.match(prompt(calls[0]), /^\/notes:write --book salt-road\n\n.*[Uu]nattended/s);
  assert.ok(!calls[0].includes('--resume'), 'the first session is new');
  for (const c of calls.slice(1)) assert.equal(c[c.indexOf('--resume') + 1], 'aaaaaaaa-0000-0000-0000-000000000001', 'later sessions resume the same one');
  assert.match(prompt(calls[1]), /continue \/notes:write from its loop state/);
  assert.equal(prompt(calls[2]), '/compact');
  assert.match(fs.readFileSync(path.join(dir, '.sir/runs/autorun.log'), 'utf8'), /usage limit.*resets[\s\S]*compact[\s\S]*done/i);
  assert.deepEqual(fs.readFileSync(path.join(bin, 'env.txt'), 'utf8').trim().split('\n'), ['1', '1', '1', '1'], 'every driven session is marked SIR_AUTORUN');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, '.sir/runs/autorun.json'), 'utf8')).status, 'done');
});

test('loop run: stops (never spins) when the loop never starts, at an author stop, or when resumes run out; refuses a kit without a loop command', () => {
  const dir = initRepo();
  const env = (bin) => ({ PATH: `${bin}:${process.env.PATH}`, SIR_LOOP_WAIT_MS: '10' });
  assert.equal(cli(dir, ['loop', 'run']).code, 1, 'the software kit has no loop');
  cli(dir, ['kit', 'add', notesKit(tmpdir(), 'loop:\n  state_file: .sir/runs/notes/loop.json\n  idle_steps: [stopped, awaiting-author, done]\n  command: /notes:write\n')]);
  setConfig(dir, 'kit', 'notes');
  const never = cli(dir, ['loop', 'run'], undefined, env(stubClaude(dir, [{ result: 'No outline yet: run /notes:outline first.' }])));
  assert.equal(never.code, 1);
  assert.equal(never.json.status, 'not-started');
  assert.match(never.json.last_message, /run \/notes:outline/);
  const author = cli(dir, ['loop', 'run'], undefined, env(stubClaude(dir, [{ step: 'awaiting-author', result: 'Approve the manuscript?' }])));
  assert.equal(author.code, 0);
  assert.equal(author.json.status, 'awaiting-author');
  assert.match(author.json.next, /claude --resume aaaaaaaa-0000-0000-0000-000000000001/);
  const stuck = cli(dir, ['loop', 'run', '--max-resumes', '1'], undefined, env(stubClaude(dir, [{ step: 'chapter' }, { result: 'c' }, { step: 'chapter' }, { result: 'c' }, { step: 'chapter' }])));
  assert.equal(stuck.code, 1);
  assert.equal(stuck.json.status, 'gave-up');
});

test('done-gate: while `sir loop run` drives the loop, the session that started it may stop; the driver\'s own sessions may not', () => {
  const doneGate = require('../hooks/bin/done-gate');
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir(), 'loop:\n  state_file: .sir/runs/notes/loop.json\n  idle_steps: [stopped, done]\n  command: /notes:write\n')]);
  setConfig(dir, 'kit', 'notes');
  fs.mkdirSync(path.join(dir, '.sir/runs/notes'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.sir/runs/notes/loop.json'), JSON.stringify({ step: 'chapter', updated: new Date().toISOString() }));
  fs.writeFileSync(path.join(dir, '.sir/runs/autorun.json'), JSON.stringify({ status: 'running', pid: process.pid }));
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's1' }), null, 'the driver carries the loop');
  process.env.SIR_AUTORUN = '1';
  try { assert.equal(doneGate.decide({ cwd: dir, session_id: 's1' }).decision, 'block', 'a driven session must not stop mid-loop'); } finally { delete process.env.SIR_AUTORUN; }
  fs.writeFileSync(path.join(dir, '.sir/runs/autorun.json'), JSON.stringify({ status: 'running', pid: 999999999 }));
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's1' }).decision, 'block', 'a dead driver carries nothing');
});

test('loop status: a driven session sees that it is the background run (driven_here), so its own /write does not refuse; --unattended is never passed on', () => {
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir(), 'loop:\n  state_file: .sir/runs/notes/loop.json\n  idle_steps: [stopped, done]\n  command: /notes:write\n')]);
  setConfig(dir, 'kit', 'notes');
  fs.writeFileSync(path.join(dir, '.sir/runs/autorun.json'), JSON.stringify({ status: 'running', pid: process.pid }));
  assert.equal(cli(dir, ['loop', 'status']).json.driven_here, false);
  assert.equal(cli(dir, ['loop', 'status'], undefined, { SIR_AUTORUN: '1' }).json.driven_here, true);
  fs.rmSync(path.join(dir, '.sir/runs/autorun.json'));
  const bin = stubClaude(dir, [{ step: 'done', result: 'Finished.' }]);
  cli(dir, ['loop', 'run', '--', '--book', 'b', '--unattended'], undefined, { PATH: `${bin}:${process.env.PATH}` });
  const first = JSON.parse(fs.readFileSync(path.join(bin, 'calls.jsonl'), 'utf8').split('\n')[0]);
  assert.match(first[first.indexOf('-p') + 1], /^\/notes:write --book b\n/);
});

test('limit-continue (StopFailure): a session that hits the usage limit mid-loop launches the background driver once; not for other errors, idle loops, driven sessions or a live driver', () => {
  const lc = require('../hooks/bin/limit-continue');
  assert.ok(require('../hooks/bin/sir-hook').HANDLERS['stop-failure'].includes('./limit-continue'));
  const hooks = JSON.parse(fs.readFileSync(path.join(ROOT, 'hooks/hooks.json'), 'utf8')).hooks;
  assert.match(hooks.StopFailure[0].hooks[0].command, /sir-hook\.js" stop-failure$/);
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir(), 'loop:\n  state_file: .sir/runs/notes/loop.json\n  idle_steps: [stopped, done]\n  command: /notes:write\n')]);
  setConfig(dir, 'kit', 'notes');
  const setLoop = (step) => { fs.mkdirSync(path.join(dir, '.sir/runs/notes'), { recursive: true }); fs.writeFileSync(path.join(dir, '.sir/runs/notes/loop.json'), JSON.stringify({ step, updated: new Date().toISOString() })); };
  const launched = [];
  const launch = (root, argv) => { launched.push({ root, argv }); };
  const limit = { hook_event_name: 'StopFailure', cwd: dir, session_id: 's1', error: 'rate_limit', last_assistant_message: "You've hit your session limit · resets 9:40pm (America/Denver)" };
  setLoop('chapter');
  lc.decide(limit, { launch });
  assert.equal(launched.length, 1);
  assert.deepEqual(launched[0].argv.slice(0, 3), ['loop', 'run', '--detach']);
  assert.ok(launched[0].argv.includes('--guard-since'), 'the driver steps aside if the loop moves on without it');
  lc.decide({ ...limit, error: 'overloaded', last_assistant_message: 'API Error: Overloaded' }, { launch });
  assert.equal(launched.length, 1, 'another API error is not a usage limit');
  lc.decide({ ...limit, error: 'unknown' }, { launch });
  assert.equal(launched.length, 2, 'the limit message is enough when the error type is not rate_limit');
  fs.writeFileSync(path.join(dir, '.sir/runs/autorun.json'), JSON.stringify({ status: 'running', pid: process.pid }));
  lc.decide(limit, { launch });
  assert.equal(launched.length, 2, 'a live driver already carries it');
  fs.rmSync(path.join(dir, '.sir/runs/autorun.json'));
  process.env.SIR_AUTORUN = '1';
  try { lc.decide(limit, { launch }); } finally { delete process.env.SIR_AUTORUN; }
  assert.equal(launched.length, 2, 'a driven session: its driver waits itself');
  setLoop('done');
  lc.decide(limit, { launch });
  assert.equal(launched.length, 2, 'an idle loop has nothing to continue');
  const seen = fs.readFileSync(path.join(dir, '.sir/runs/stop-failures.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(seen.length, 6, 'every API-error stop is recorded');
  assert.equal(seen[1].error, 'overloaded');
});

test('loop run --guard-since: a waiting driver steps aside (taken-over) when someone else moved the loop on after the limit', () => {
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir(), 'loop:\n  state_file: .sir/runs/notes/loop.json\n  idle_steps: [stopped, done]\n  command: /notes:write\n')]);
  setConfig(dir, 'kit', 'notes');
  const since = new Date(Date.now() - 60e3).toISOString();
  fs.mkdirSync(path.join(dir, '.sir/runs/notes'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.sir/runs/notes/loop.json'), JSON.stringify({ step: 'chapter', updated: new Date().toISOString() }));
  const bin = stubClaude(dir, [{ step: 'chapter' }]);
  const r = cli(dir, ['loop', 'run', '--guard-since', since], undefined, { PATH: `${bin}:${process.env.PATH}` });
  assert.equal(r.json.status, 'taken-over');
  assert.ok(!fs.existsSync(path.join(bin, 'calls.jsonl')), 'no session was started');
});

test('loop stop: ends a background driver (the author took over) and records it', () => {
  const dir = initRepo();
  cli(dir, ['kit', 'add', notesKit(tmpdir(), 'loop:\n  state_file: .sir/runs/notes/loop.json\n  idle_steps: [stopped, done]\n  command: /notes:write\n')]);
  setConfig(dir, 'kit', 'notes');
  const { spawn } = require('child_process');
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
  fs.mkdirSync(path.join(dir, '.sir/runs'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.sir/runs/autorun.json'), JSON.stringify({ status: 'running', pid: sleeper.pid, waiting_until: new Date(Date.now() + 3600e3).toISOString() }));
  const r = cli(dir, ['loop', 'stop', '--reason', 'the author resumed in their session']);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.stopped, sleeper.pid);
  const s = JSON.parse(fs.readFileSync(path.join(dir, '.sir/runs/autorun.json'), 'utf8'));
  assert.equal(s.status, 'cancelled');
  assert.match(s.reason, /author resumed/);
  assert.equal(cli(dir, ['loop', 'stop']).json.stopped, null, 'nothing running: a no-op');
  sleeper.kill();
});
