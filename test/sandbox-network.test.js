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

