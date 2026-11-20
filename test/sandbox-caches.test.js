'use strict';
// What a Node build writes and fetches outside the project inside the OS sandbox. In a real /sir:yolo run, with the
// registry allowed, the scaffold still stopped: npm could not write its cache (~/.npm, EPERM), and Playwright could not
// download its browser (cdn.playwright.dev, 403) or write the folder it keeps them in. sir allows npm's cache in any
// Node repo, including one with no code yet whose allow list names the npm registry, and Playwright's host and folder
// once the project depends on it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo } = require('./helpers');
const readiness = require('../lib/readiness');
const { sandboxNeeds, sandboxDomains } = require('../lib/stack');

const put = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };
const local = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.local.json'), 'utf8'));
const PW = JSON.stringify({ devDependencies: { '@playwright/test': '1.50.0' } });

test('npm\'s cache and Playwright\'s browser folder are writable in every repo, including one with no code yet', () => {
  for (const dir of [initRepo(), initRepo({ 'package.json': '{}' })]) {
    assert.ok(sandboxNeeds(dir, { platform: 'darwin' }).allowWrite.includes('~/.npm'));
    assert.ok(sandboxNeeds(dir, { platform: 'darwin' }).allowWrite.includes('~/Library/Caches/ms-playwright'));
    assert.ok(sandboxNeeds(dir, { platform: 'linux' }).allowWrite.includes('~/.cache/ms-playwright'));
  }
  const dir = initRepo();
  readiness.sandboxLocal(dir, { write: true, platform: 'linux' });
  assert.ok(local(dir).sandbox.filesystem.allowWrite.includes('~/.npm'));
});

test('a project that depends on Playwright gets its download host in the proposed allow list', () => {
  const pw = initRepo({ 'package.json': PW });
  assert.deepEqual(sandboxDomains(pw), ['cdn.playwright.dev']);
  assert.ok(readiness.sandboxProposal(pw).network.allowedDomains.includes('cdn.playwright.dev'));
  const plain = initRepo({ 'package.json': '{}' });
  assert.deepEqual(sandboxDomains(plain), []);
});
