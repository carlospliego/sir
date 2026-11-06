'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const rel = require('../scripts/release');

test('release: bump', () => {
  assert.equal(rel.bump('4.0.0', 'patch'), '4.0.1');
  assert.equal(rel.bump('4.0.9', 'minor'), '4.1.0');
  assert.equal(rel.bump('4.3.2', 'major'), '5.0.0');
  assert.throws(() => rel.bump('4.0', 'patch'), /semver/);
  assert.throws(() => rel.bump('4.0.0', 'huge'), /patch, minor or major/);
});

test('release: changelog dating moves [Unreleased] under the version and refuses an empty release', () => {
  const cl = '# Changelog\n\n## [Unreleased]\n\n### Fixed\n- a bug\n\n## [4.0.0] — 2026-10-21\n- old\n';
  assert.equal(rel.unreleased(cl), '### Fixed\n- a bug');
  const out = rel.dateChangelog(cl, '4.0.1', '2026-11-06');
  assert.match(out, /## \[Unreleased\]\n\n## \[4\.0\.1\] — 2026-11-06\n\n### Fixed\n- a bug\n\n## \[4\.0\.0\]/);
  assert.equal(rel.unreleased(out), '');
  assert.throws(() => rel.dateChangelog(out, '4.0.2', '2026-11-07'), /no entries/);
  assert.throws(() => rel.dateChangelog('# Changelog\n', '1.0.0', 'd'), /no ## \[Unreleased\]/);
});

test('release: setVersion rewrites every manifest version and keeps formatting', () => {
  const t = '{\n  "name": "sir",\n  "plugins": [{ "name": "sir", "version": "4.0.0" }],\n  "version": "4.0.0"\n}\n';
  assert.equal(rel.setVersion(t, '4.0.0', '4.0.1'), t.replace(/4\.0\.0/g, '4.0.1'));
  assert.throws(() => rel.setVersion(t, '9.9.9', '1.0.0'), /no "version"/);
  // The real manifests all carry the current version (lint also checks they agree).
  const root = path.join(__dirname, '..');
  const v = JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin/plugin.json'), 'utf8')).version;
  for (const f of ['.claude-plugin/plugin.json', '.claude-plugin/marketplace.json', 'package.json']) {
    assert.doesNotThrow(() => rel.setVersion(fs.readFileSync(path.join(root, f), 'utf8'), v, '0.0.0'), f);
  }
});

test('release: CI check runs must all have completed successfully', () => {
  assert.equal(rel.judgeCheckRuns([]).ok, false);
  assert.match(rel.judgeCheckRuns([{ name: 'check (ubuntu, 22)', status: 'in_progress', conclusion: null }]).detail, /still running/);
  assert.match(rel.judgeCheckRuns([{ name: 'a', status: 'completed', conclusion: 'success' }, { name: 'b', status: 'completed', conclusion: 'failure' }]).detail, /failed: b \(failure\)/);
  assert.equal(rel.judgeCheckRuns([{ name: 'a', status: 'completed', conclusion: 'success' }]).ok, true);
});

test('release: the live cases the gate runs exist', () => {
  for (const c of rel.LIVE_CASES) assert.ok(fs.existsSync(path.join(__dirname, '..', 'evals-live', c, 'prompt.md')), c);
});

test('release: only the release branch may change the version', () => {
  assert.equal(rel.guardVersionChange('4.0.0', '4.0.0', 'fix/x').ok, true);
  assert.equal(rel.guardVersionChange('4.0.0', '4.0.1', 'release/v4.0.1').ok, true);
  assert.match(rel.guardVersionChange('4.0.0', '4.0.1', 'fix/x').detail, /only `npm run release/);
  assert.equal(rel.guardVersionChange('4.0.0', '4.1.0', 'release/v4.0.1').ok, false, 'branch must name the new version');
});
