'use strict';
// A run's sandbox must let the build reach what it needs. In a real /sir:yolo run the repo committed a sandbox whose
// allow list reached only GitHub, the shape sir proposes for a repo with no code yet. `sir yolo start` started anyway and
// `sir build start` moved the main checkout to the scaffold's branch, then the agent probed and found that it could not
// install packages from npm or bind a local port for its tests, and stopped. sir now allows local binding and refuses a
// run, before anything changes, whose allow list reaches only the git host.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, tmpdir } = require('./helpers');
const readiness = require('../lib/readiness');

const settingsFile = (dir, name = 'settings.json') => path.join(dir, '.claude', name);
const put = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const GITHUB_ONLY = { sandbox: { enabled: true, network: { allowedDomains: ['github.com', '*.github.com', '*.githubusercontent.com'] } } };
const home = () => tmpdir('sir-home-');

test('sir\'s proposed sandbox allows local binding, and keeps an explicit false', () => {
  assert.equal(readiness.sandboxProposal(initRepo()).network.allowLocalBinding, true);
  const dir = initRepo({ 'package.json': '{}' });
  readiness.suggestSettings(dir, { write: true });
  assert.equal(read(settingsFile(dir)).sandbox.network.allowLocalBinding, true);
  put(settingsFile(dir), { sandbox: { enabled: true, network: { allowLocalBinding: false, allowedDomains: ['github.com'] } } });
  readiness.suggestSettings(dir, { write: true });
  assert.equal(read(settingsFile(dir)).sandbox.network.allowLocalBinding, false, 'the owner\'s explicit false is kept');
});

test('suggest-settings --stack adds that stack\'s registries to a repo with no code yet', () => {
  const dir = initRepo();
  const r = cli(dir, ['policy', 'suggest-settings', '--write', '--stack', 'node']);
  assert.equal(r.code, 0, r.stdout);
  const d = read(settingsFile(dir)).sandbox.network.allowedDomains;
  assert.ok(d.includes('registry.npmjs.org') && d.includes('github.com'), JSON.stringify(d));
  const bad = cli(dir, ['policy', 'suggest-settings', '--stack', 'cobol']);
  assert.notEqual(bad.code, 0);
  assert.match(bad.json.error, /unknown stack "cobol".*node/);
});

test('the run settings allow local binding, unless the owner set it false', () => {
  const dir = initRepo();
  readiness.sandboxLocal(dir, { write: true, platform: 'linux' });
  assert.equal(read(settingsFile(dir, 'settings.local.json')).sandbox.network.allowLocalBinding, true);
  const owner = initRepo();
  put(settingsFile(owner), { sandbox: { enabled: true, network: { allowLocalBinding: false } } });
  readiness.sandboxLocal(owner, { write: true, platform: 'linux' });
  assert.equal(read(settingsFile(owner, 'settings.local.json')).sandbox.network.allowLocalBinding, undefined);
});

test('a run whose sandbox reaches only the git host is refused before anything changes', () => {
  // No code yet: no stack to name, so the refusal says how to name the scaffold's.
  const empty = initRepo({ 'b.md': '# brief\n' });
  put(settingsFile(empty), GITHUB_ONLY);
  git(empty, 'add', '-A'); git(empty, 'commit', '-q', '-m', 'sandbox on');
  let r = cli(empty, ['build', 'start', 'scaffold', '--brief', 'b.md'], undefined, { HOME: home() });
  assert.notEqual(r.code, 0, r.stdout);
  assert.match(r.json.reason, /reaches only the git host/);
  assert.match(r.json.reason, /policy suggest-settings --write --stack <[a-z|.]+>/);
  assert.equal(git(empty, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main', 'the checkout did not move');
  assert.equal(fs.existsSync(path.join(empty, '.sir/runs/build/scaffold/state.json')), false, 'no build state');

  // A detected stack: the refusal names its registries.
  const node = initRepo({ 'package.json': '{}', 'b.md': '# brief\n' });
  put(settingsFile(node), { sandbox: { enabled: true } });
  r = cli(node, ['build', 'start', 'feat', '--brief', 'b.md'], undefined, { HOME: home() });
  assert.notEqual(r.code, 0, r.stdout);
  assert.match(r.json.reason, /registry\.npmjs\.org/);
  assert.match(r.json.reason, /policy suggest-settings --write --cwd/);
});

test('any domain beyond the git host passes: a registry, a mirror, or one from another settings layer', () => {
  for (const domains of [['github.com', 'registry.npmjs.org'], ['github.com', 'npm.internal.example.com']]) {
    const dir = initRepo({ 'package.json': '{}' });
    put(settingsFile(dir), { sandbox: { enabled: true, network: { allowedDomains: domains } } });
    assert.equal(readiness.networkGap(dir, { home: home() }), null, domains.join(','));
  }
  const user = home();
  put(path.join(user, '.claude', 'settings.json'), { sandbox: { network: { allowedDomains: ['registry.npmjs.org'] } } });
  const dir = initRepo({ 'package.json': '{}' });
  put(settingsFile(dir), GITHUB_ONLY);
  assert.equal(readiness.networkGap(dir, { home: user }), null, 'the user layer\'s domains count');
});
