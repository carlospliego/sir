'use strict';
// CHANGELOG.md [Unreleased] names every user-visible change of the hands-off branch in Keep a Changelog
// sections, not only as task titles under "Shipped tasks".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./helpers');

const text = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
const unreleased = /## \[Unreleased\]\n([\s\S]*?)(?=\n## \[)/.exec(text)[1];
const section = (name) => {
  const m = new RegExp(`(?:^|\\n)### ${name}\\n([\\s\\S]*?)(?=\\n### |$)`).exec(unreleased);
  assert.ok(m, `[Unreleased] has a ### ${name} section`);
  return m[1];
};

test('CHANGELOG [Unreleased]: one heading per section', () => {
  for (const name of ['Added', 'Changed', 'Fixed', 'Removed', 'Shipped tasks']) {
    assert.ok((unreleased.match(new RegExp(`^### ${name}$`, 'gm')) || []).length <= 1, `one ### ${name}`);
  }
});

test('CHANGELOG [Unreleased] Removed: multi-task /sir:do and the implementer agent', () => {
  const removed = section('Removed');
  assert.match(removed, /`\/sir:do A B C`/);
  assert.match(removed, /`\/sir:do next N`/);
  assert.match(removed, /`sir:implementer`/);
  assert.match(removed, /`sir return check implementer`/);
});

test('CHANGELOG [Unreleased] Added: ship ready and its exit codes, ship commit --paths, pre_existing and base, SIR_HOOK_STDIN_MS', () => {
  const added = section('Added');
  const ready = added.split('\n').find((l) => l.includes('`sir ship ready --pr'));
  assert.ok(ready, 'an entry for sir ship ready');
  for (const code of ['0', '1', '2', '3', '4']) assert.match(ready, new RegExp(`(?:exit|,) ${code} `, 'i'), `exit ${code}`);
  assert.match(added, /`sir ship commit --paths/);
  assert.match(added, /`pre_existing`/);
  assert.match(added, /`base`/);
  assert.match(added, /`checks\.setup`/);
  assert.match(added, /`SIR_HOOK_STDIN_MS`/);
});

test('CHANGELOG [Unreleased] Changed: the gate fails closed', () => {
  assert.match(section('Changed'), /fails closed/);
});
