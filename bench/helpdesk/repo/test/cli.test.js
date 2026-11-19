'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('../src/store');
const cli = require('../src/cli');

test('parseArgs splits flags and positionals', () => {
  assert.deepEqual(cli.parseArgs(['move', 'T-1', '--by', 'ana', '--open']), { positional: ['move', 'T-1'], flags: { by: 'ana', open: true } });
});

test('a session of commands', () => {
  const clock = { t: Date.parse('2026-04-01T09:00:00Z') };
  const store = S.createStore({ now: () => clock.t });
  const run = (...a) => cli.run(a, { store });
  assert.deepEqual(run('create', '--title', 'Laptop slow', '--assignee', 'ana').lines, ['created T-1']);
  assert.deepEqual(run('move', 'T-1', 'triaged').lines, ['T-1 is triaged']);
  assert.deepEqual(run('workload').lines, ['ana  1']);
  assert.deepEqual(run('report').lines, ['2026-04-01  opened 1  resolved 0']);
  assert.deepEqual(run('notify').lines, ['to ana: T-1 "Laptop slow" was assigned to you']);
  assert.equal(run('move', 'T-1', 'answered').code, 1);
  assert.equal(run('frobnicate').code, 2);
  assert.equal(run('create').code, 2);
});

test('main keeps the desk in a file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'helpdesk-'));
  const file = path.join(dir, 'desk.json');
  const quiet = { HELPDESK_FILE: file };
  const write = process.stdout.write;
  process.stdout.write = () => true;
  try {
    assert.equal(cli.main(['create', '--title', 'one'], quiet), 0);
    assert.equal(cli.main(['create', '--title', 'two'], quiet), 0);
  } finally {
    process.stdout.write = write;
  }
  const store = cli.load(file);
  assert.equal(store.tickets.size, 2);
  assert.equal(store.counters.ticket, 2);
});
