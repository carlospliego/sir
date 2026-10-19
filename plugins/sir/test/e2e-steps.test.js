'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { usageLimited, armedInterrupt } = require('../scripts/e2e-steps');

const line = (o) => JSON.stringify(o);

test('a usage limit hit mid-session counts even when later results in the same session are empty', () => {
  // Background agents re-invoke a headless session: it can report several results, and the last one
  // after the limit was hit is often empty — the step must still count as stopped by the limit.
  const out = [
    line({ type: 'result', subtype: 'success', result: 'All five specialists are running in the background.' }),
    line({ type: 'result', subtype: 'success', result: "You've hit your session limit · resets 6am (America/Denver)" }),
    line({ type: 'result', subtype: 'success', result: '' }),
  ].join('\n');
  assert.ok(usageLimited(out, ''));
});

test('a session with no limit message is not usage-limited; nor is a mention inside a tool call', () => {
  const out = [
    line({ type: 'assistant', message: { content: [{ type: 'tool_use', input: { command: "grep 'hit your session limit' x" } }] } }),
    line({ type: 'result', subtype: 'success', result: 'The spec is accepted.' }),
  ].join('\n');
  assert.equal(usageLimited(out, ''), false);
  assert.ok(usageLimited('', "Error: You've hit your usage limit"));
  assert.ok(usageLimited('Claude usage limit reached', ''));
});

test('interrupts are armed in order on whichever session is running, each until it fires; never on /compact', () => {
  const ints = [{ pattern: 'chapter 2' }, { pattern: 'final-gate' }];
  assert.deepEqual(armedInterrupt(ints, 0, '/sir-book:init-book "X"'), ints[0]);
  assert.equal(armedInterrupt(ints, 0, '/compact'), null);
  // The first has fired: a later resume session (not a fixed scripted step) carries the second.
  assert.deepEqual(armedInterrupt(ints, 1, '/sir-book:write\n\nResume…'), ints[1]);
  assert.equal(armedInterrupt(ints, 2, '/sir-book:write'), null);
  assert.equal(armedInterrupt(undefined, 0, '/sir-book:write'), null);
});

test('a judged file is shown whole (a long book keeps its first chapters); only logs are tail-cut', () => {
  const { judgeContent } = require('../scripts/e2e-steps');
  const book = 'CHAPTER ONE ' + 'x'.repeat(200000) + ' THE END';
  const shown = judgeContent(book, { source: 'file', path: 'book.md' });
  assert.ok(shown.text.startsWith('CHAPTER ONE') && shown.text.endsWith('THE END'));
  const log = judgeContent('START ' + 'y'.repeat(200000), 'trace');
  assert.ok(!log.text.startsWith('START') && log.text.length <= 60000);
  // Past what one judge can read, a file is an error, never silently cut.
  assert.ok(judgeContent('z'.repeat(700000), { source: 'file', path: 'book.md' }).error);
});

test('early stop: a session that ends while the loop is mid-run; not a planning session before the loop exists, a /compact, an idle loop or a finished case', () => {
  const { earlyStop } = require('../scripts/e2e-steps');
  const idle = { path: 'loop.json', pattern: '"step": "(stopped|done)"' };
  const s = (o) => earlyStop({ end: 'success', prompt: '/sir-book:write', idle, read: () => '{"step": "chapter"}', done: false, ...o });
  assert.equal(s({}), true, 'ended on its own mid-loop');
  assert.equal(s({ read: () => null }), false, 'the loop has not started: a planning session');
  assert.equal(s({ read: () => '{"step": "done"}' }), false);
  assert.equal(s({ prompt: '/compact' }), false);
  assert.equal(s({ end: 'interrupted' }), false);
  assert.equal(s({ done: true }), false);
  assert.equal(s({ idle: null }), false, 'a case without an idle condition');
});
