'use strict';
// GAPS.md G10: a hands-off /sir:build is told when Claude Code's OS sandbox is off, and docs/threat-model.md says
// what sir's gate stops, what it does not, and what the user must provide. Thoughtworks Radar Vol 35 lists
// sandboxed execution as a precondition for unattended builds; Anthropic: the per-call gate is not a boundary.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, tmpdir } = require('./helpers');
const readiness = require('../lib/readiness');

const ROOT = path.join(__dirname, '..');
const write = (f, obj) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(obj)); };

test('sandboxStatus reads user, project and local settings; the most specific one wins', () => {
  const home = tmpdir('home-');
  const repo = tmpdir('repo-');
  assert.deepEqual(readiness.sandboxStatus(repo, { home }), { enabled: false, source: null });
  write(path.join(home, '.claude/settings.json'), { sandbox: { enabled: true } });
  assert.deepEqual(readiness.sandboxStatus(repo, { home }), { enabled: true, source: 'user' });
  write(path.join(repo, '.claude/settings.json'), { sandbox: { enabled: false } });
  assert.deepEqual(readiness.sandboxStatus(repo, { home }), { enabled: false, source: 'project' });
  write(path.join(repo, '.claude/settings.local.json'), { sandbox: { enabled: true } });
  assert.deepEqual(readiness.sandboxStatus(repo, { home }), { enabled: true, source: 'local' });
  fs.writeFileSync(path.join(repo, '.claude/settings.local.json'), '{not json');
  assert.equal(readiness.sandboxStatus(repo, { home }).source, 'project', 'an unreadable file is skipped');
});

test('sir build start warns when the sandbox is off, and not when it is on', () => {
  const brief = (dir) => { fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true }); fs.writeFileSync(path.join(dir, 'work/briefs/feat-x.md'), '# X\n'); };
  const home = tmpdir('home-');
  const off = initRepo({ 'src/a.js': '1;\n' });
  brief(off);
  const r = cli(off, ['build', 'start', 'feat-x', '--brief', 'work/briefs/feat-x.md'], undefined, { HOME: home });
  assert.equal(r.code, 0, r.stdout);
  const w = (r.json.warnings || []).find((x) => /sandbox/i.test(x));
  assert.ok(w, JSON.stringify(r.json));
  assert.match(w, /sir policy suggest-settings --write/, 'it says how to turn it on');
  assert.match(w, /docs\/threat-model\.md/);
  const on = initRepo({ 'src/a.js': '1;\n', '.claude/settings.json': JSON.stringify({ sandbox: { enabled: true, network: { allowedDomains: ['github.com', 'registry.npmjs.org'] } } }) });
  brief(on);
  const r2 = cli(on, ['build', 'start', 'feat-x', '--brief', 'work/briefs/feat-x.md'], undefined, { HOME: home });
  assert.equal(r2.code, 0, r2.stdout);
  assert.ok(!(r2.json.warnings || []).some((x) => /sandbox/i.test(x)), JSON.stringify(r2.json.warnings));
});

test('docs/threat-model.md covers what the gate stops, what it does not, and what the user provides; the README links it', () => {
  const doc = fs.readFileSync(path.join(ROOT, 'docs/threat-model.md'), 'utf8');
  for (const h of ['## What sir stops', '## What sir does not stop', '## What you provide', '## For a hands-off /sir:build']) assert.ok(doc.includes(h), h);
  for (const topic of [/prompt injection/i, /network/i, /credential/i, /sandbox/i, /denyInsteadOfPrompting/, /2\.1\.319/, /supply chain|plugins? you install/i]) assert.match(doc, topic);
  assert.match(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8'), /\(docs\/threat-model\.md\)/);
});
