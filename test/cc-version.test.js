'use strict';
// GAPS.md G15: sir pins a minimum Claude Code version. 2.1.319 fixed a sandbox escape when creating a worktree
// (sir runs every task in one), two Bash permission bypasses, and `claude -p` in auto mode exiting 0 on refusals.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { initRepo, cli, tmpdir } = require('./helpers');
const cc = require('../lib/ccversion');

const ROOT = path.join(__dirname, '..');

// A fake `claude` on PATH that prints the given --version line (or exits 1 for null).
function fakeClaude(versionLine) {
  const dir = tmpdir('fake-claude-');
  const f = path.join(dir, 'claude');
  fs.writeFileSync(f, versionLine === null ? '#!/bin/sh\nexit 1\n' : `#!/bin/sh\necho "${versionLine}"\n`);
  fs.chmodSync(f, 0o755);
  return { PATH: `${dir}:${process.env.PATH}` };
}

test('the minimum is 2.1.319 and versions compare numerically', () => {
  assert.equal(cc.MIN_CLAUDE_CODE, '2.1.319');
  assert.equal(cc.parse('2.1.319 (Claude Code)'), '2.1.319');
  assert.equal(cc.parse('garbage'), null);
  assert.ok(cc.compare('2.1.319', '2.1.40') > 0, 'numeric, not lexical');
  assert.ok(cc.compare('2.1.318', '2.1.319') < 0);
  assert.equal(cc.compare('2.1.319', '2.1.319'), 0);
  assert.ok(cc.compare('3.0.0', '2.9.999') > 0);
});

test('check: ok at or above the minimum, too_old below it, unknown when claude cannot be asked', () => {
  assert.deepEqual(cc.check('2.1.319'), { ok: true, version: '2.1.319', min: '2.1.319', status: 'ok' });
  assert.equal(cc.check('2.2.0').status, 'ok');
  assert.equal(cc.check('2.1.318').status, 'too_old');
  assert.equal(cc.check('2.1.318').ok, false);
  assert.equal(cc.check(null).status, 'unknown');
  assert.equal(cc.check(null).ok, true, 'an unknown version never blocks');
});

test('sir build start refuses below the minimum and names both versions; it starts at or above it', () => {
  const brief = (dir) => { fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true }); fs.writeFileSync(path.join(dir, 'work/briefs/feat-x.md'), '# X\n'); };
  const old = initRepo({ 'src/a.js': '1;\n' });
  brief(old);
  const r = cli(old, ['build', 'start', 'feat-x', '--brief', 'work/briefs/feat-x.md'], undefined, fakeClaude('2.1.300 (Claude Code)'));
  assert.equal(r.code, 1, r.stdout);
  assert.match(r.json.reason, /2\.1\.300/);
  assert.match(r.json.reason, /2\.1\.319/);
  const ok = initRepo({ 'src/a.js': '1;\n' });
  brief(ok);
  assert.equal(cli(ok, ['build', 'start', 'feat-x', '--brief', 'work/briefs/feat-x.md'], undefined, fakeClaude('2.1.319 (Claude Code)')).code, 0);
  const unknown = initRepo({ 'src/a.js': '1;\n' });
  brief(unknown);
  const u = cli(unknown, ['build', 'start', 'feat-x', '--brief', 'work/briefs/feat-x.md'], undefined, fakeClaude(null));
  assert.equal(u.code, 0, 'an unknown version does not block');
  assert.ok((u.json.warnings || []).some((w) => /Claude Code version/.test(w)), 'but it warns');
});

test('sir init apply warns below the minimum', () => {
  const fresh = tmpdir('init-old-');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: fresh });
  const a = cli(fresh, ['init', 'apply', '--json', '{"prefix":"OLD","name":"old-app"}'], undefined, fakeClaude('2.1.200 (Claude Code)'));
  assert.equal(a.code, 0, a.stdout);
  assert.ok((a.json.warnings || []).some((w) => /2\.1\.200/.test(w) && /2\.1\.319/.test(w)), JSON.stringify(a.json.warnings));
});

test('the README states the minimum Claude Code version', () => {
  assert.match(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8'), /Claude Code 2\.1\.319 or later/);
});
