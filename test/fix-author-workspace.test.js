'use strict';
// fix-author's working-copy recipe must pass the gate it runs under. In project A's p9 builds the fix
// stage lost turns to denials: fix-author built scratch copies with mktemp and /tmp and checked
// patches with `git apply --check`, all outside its `.sir/runs/fix/` lane. The agent now gets a
// recipe that stays inside the lane; this test runs each command of it through the real gate as
// sir:fix-author, runs it, checks that git applies the diff it makes, and pins what it forbids.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, initRepo } = require('./helpers');
const { spawnSync } = require('child_process');
const policy = require('../lib/policy');

const doc = fs.readFileSync(path.join(ROOT, 'agents', 'fix-author.md'), 'utf8');
const section = (doc.split(/\n## /).find((s) => s.startsWith('Working copy')) || '');

test('fix-author.md has a working-copy section that forbids writes outside its lane', () => {
  assert.ok(section, 'agents/fix-author.md has a "## Working copy" section');
  for (const s of ['mktemp', '/tmp', 'git apply', 'Write tool']) assert.ok(section.includes(s), `names ${s}`);
});

test('the working-copy recipe passes the gate as sir:fix-author and yields a diff git applies', () => {
  const dir = initRepo({ 'src/a.js': 'module.exports = 1;\n' });
  const blocks = [...section.matchAll(/```sh\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.equal(blocks.length, 1, 'the recipe is one shell block');
  const fill = (l) => l
    .replace(/<out>/g, '.sir/runs/fix/r1')
    .replace(/<finding_id>/g, 'F-correctness-1')
    .replace(/<dir>/g, 'src')
    .replace(/<file>/g, 'a.js');
  const lines = blocks[0].split('\n').map((l) => l.trim()).filter(Boolean).map(fill);
  assert.equal(lines.length, 3);
  for (const command of lines) {
    assert.doesNotMatch(command, /</, `placeholder left in: ${command}`);
    const r = policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: dir, sessionId: 'fa-ws', agentType: 'sir:fix-author' });
    assert.notEqual(r.decision, 'deny', `${command}: ${r.reason}`);
    const run = spawnSync('/bin/sh', ['-c', command], { cwd: dir, encoding: 'utf8' });
    assert.ok(run.status === 0 || (command.startsWith('diff ') && run.status === 1), `${command}: exit ${run.status} ${run.stderr}`);
    // The Write step: the fixed version over the copy.
    if (command.startsWith('cp ')) {
      const w = policy.evaluate({ toolName: 'Write', toolInput: { file_path: path.join(dir, '.sir/runs/fix/r1/w/src/a.js'), content: 'x' }, cwd: dir, sessionId: 'fa-ws', agentType: 'sir:fix-author' });
      assert.notEqual(w.decision, 'deny', w.reason);
      fs.writeFileSync(path.join(dir, '.sir/runs/fix/r1/w/src/a.js'), 'module.exports = 2;\n');
    }
  }
  const check = spawnSync('git', ['apply', '--check', '.sir/runs/fix/r1/F-correctness-1.diff'], { cwd: dir, encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr);
});

test('what the recipe forbids is what the gate denies sir:fix-author', () => {
  const dir = initRepo();
  for (const command of ['D=$(mktemp -d); cp -R test $D/test', 'cp src/a.js /tmp/a.js', 'git apply .sir/runs/fix/r1/F-1.diff']) {
    const r = policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: dir, sessionId: 'fa-ws', agentType: 'sir:fix-author' });
    assert.equal(r.decision, 'deny', command);
  }
});

test('git apply --check (and --stat, --numstat, --summary) writes nothing, so the gate lets fix-author run it; git apply still may not', () => {
  const dir = initRepo();
  const ev = (command) => policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: dir, sessionId: 'fa-ws', agentType: 'sir:fix-author' });
  for (const c of ['git apply --check .sir/runs/fix/r1/F-1.diff', 'git apply --stat .sir/runs/fix/r1/F-1.diff', 'git apply --numstat --summary .sir/runs/fix/r1/F-1.diff']) assert.notEqual(ev(c).decision, 'deny', c);
  for (const c of ['git apply .sir/runs/fix/r1/F-1.diff', 'git apply --check --apply .sir/runs/fix/r1/F-1.diff', 'git apply --index .sir/runs/fix/r1/F-1.diff']) assert.equal(ev(c).decision, 'deny', c);
});
