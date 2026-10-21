'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { manuscript, lastJson, median, winRates, pairings } = require('../scripts/book-compare');

test('book-compare: the compiled book if there is one, else the chapters in order', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cmp-'));
  const m = path.join(cwd, 'books', 'b', 'manuscript');
  fs.mkdirSync(m, { recursive: true });
  fs.writeFileSync(path.join(cwd, 'books', 'b', 'spec.md'), 'SPEC');
  fs.writeFileSync(path.join(m, 'ch-02.md'), 'two');
  fs.writeFileSync(path.join(m, 'ch-01.md'), 'one');
  assert.deepEqual(manuscript(cwd), { spec: 'SPEC', text: 'one\n\ntwo' });
  fs.writeFileSync(path.join(m, 'book.md'), 'BOOK');
  assert.equal(manuscript(cwd).text, 'BOOK');
  assert.equal(manuscript(os.tmpdir() + '/nope-' + Date.now()), null);
});

test('book-compare: the last parsable json block is the verdict', () => {
  assert.deepEqual(lastJson('reasons\n```json\n{"x": 1}\n```\nmore\n```json\n{"overall": "2"}\n```'), { overall: '2' });
  assert.deepEqual(lastJson('```json\n{"x": 1}\n```\n```json\nnot json\n```'), { x: 1 });
  assert.equal(lastJson('no block'), null);
});

test('book-compare: medians, win rates (a tie is half a win) and blind pairs in both orders across settings only', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
  const w = winRates([{ a: 'A', b: 'B', winner: 'a' }, { a: 'B', b: 'A', winner: 'tie' }]);
  assert.deepEqual(w.A, { wins: 1.5, games: 2, rate: 0.75 });
  assert.deepEqual(w.B, { wins: 0.5, games: 2, rate: 0.25 });
  const p = pairings([{ label: 'A' }, { label: 'A' }, { label: 'B' }]);
  assert.equal(p.length, 4, 'two A books against one B book, both orders; never A against A');
  assert.ok(p.every(([x, y]) => x.label !== y.label));
});
