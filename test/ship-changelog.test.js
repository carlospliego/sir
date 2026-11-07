'use strict';
// lib/ship.js updateChangelog: one `### Shipped tasks` heading per section, task ids listed once.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { tmpdir } = require('./helpers');
const ship = require('../lib/ship');

function changelog(text, opts) {
  const dir = tmpdir('sir-changelog-');
  fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), text);
  ship.updateChangelog(dir, 'CHANGELOG.md', { date: '2026-11-06', version: null, entries: [], ...opts });
  return fs.readFileSync(path.join(dir, 'CHANGELOG.md'), 'utf8');
}

const count = (text, re) => (text.match(re) || []).length;

const EXISTING = '# Changelog\n\n## [Unreleased]\n\n### Fixed\n- a fix\n\n### Shipped tasks\n- DEMO-001 — First\n\n## [1.0.0] — 2026-01-01\n- old\n';

test('updateChangelog (no version): appends under the existing `### Shipped tasks` heading, never a second one', () => {
  const out = changelog(EXISTING, { entries: ['DEMO-002 — Second'] });
  assert.equal(count(out, /^### Shipped tasks$/gm), 1, out);
  assert.match(out, /## \[Unreleased\]\n\n### Fixed\n- a fix\n\n### Shipped tasks\n- DEMO-001 — First\n- DEMO-002 — Second\n\n## \[1\.0\.0\]/);
});

test('updateChangelog: a task id already listed is not repeated', () => {
  const out = changelog(EXISTING, { entries: ['DEMO-001 — First', 'DEMO-002 — Second'] });
  assert.equal(count(out, /DEMO-001/g), 1, out);
  assert.equal(count(out, /DEMO-002/g), 1, out);
  const again = changelog(out, { entries: ['DEMO-002 — Second'] });
  assert.equal(again, out, 'idempotent');
});

test('updateChangelog (version): the release section has one `### Shipped tasks` heading holding old and new entries', () => {
  const out = changelog(EXISTING, { version: '1.1.0', entries: ['DEMO-002 — Second'] });
  assert.equal(count(out, /^### Shipped tasks$/gm), 1, out);
  assert.match(out, /## \[Unreleased\]\n\n## \[1\.1\.0\] — 2026-11-06\n\n### Fixed\n- a fix\n\n### Shipped tasks\n- DEMO-001 — First\n- DEMO-002 — Second\n\n## \[1\.0\.0\]/);
});

test('updateChangelog: duplicate `### Shipped tasks` headings left by earlier ships collapse into one', () => {
  const dup = '# Changelog\n\n## [Unreleased]\n\n### Shipped tasks\n- DEMO-001 — First\n\n### Shipped tasks\n- DEMO-002 — Second\n- DEMO-001 — First\n';
  const out = changelog(dup, { entries: ['DEMO-003 — Third'] });
  assert.equal(count(out, /^### Shipped tasks$/gm), 1, out);
  assert.match(out, /### Shipped tasks\n- DEMO-001 — First\n- DEMO-002 — Second\n- DEMO-003 — Third\n/);
});

test('updateChangelog (version already released on this branch): merges into that section, no second version heading', () => {
  const once = changelog(EXISTING, { version: '1.1.0', entries: ['DEMO-002 — Second'] });
  const withNew = once.replace('## [Unreleased]\n', '## [Unreleased]\n\n### Added\n- a later feature\n');
  const out = changelog(withNew, { version: '1.1.0', entries: ['DEMO-003 — Third'] });
  assert.equal(count(out, /^## \[1\.1\.0\]/gm), 1, out);
  assert.equal(count(out, /^### Shipped tasks$/gm), 1, out);
  assert.match(out, /## \[Unreleased\]\n\n## \[1\.1\.0\] — 2026-11-06\n\n### Fixed\n- a fix\n\n### Added\n- a later feature\n\n### Shipped tasks\n- DEMO-001 — First\n- DEMO-002 — Second\n- DEMO-003 — Third\n\n## \[1\.0\.0\]/);
});
