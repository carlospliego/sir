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

test('resetAt: the reset time in a usage-limit message, as the next such instant in its time zone', () => {
  const { resetAt } = require('../scripts/e2e-steps');
  // 2026-10-18 20:52 UTC is 14:52 in Denver (MDT, UTC-6).
  const now = Date.parse('2026-10-18T20:52:00Z');
  assert.equal(resetAt("You've hit your session limit · resets 4:40pm (America/Denver)", now).toISOString(), '2026-10-18T22:40:00.000Z');
  assert.equal(resetAt('limit · resets 9pm (America/Denver)', now).toISOString(), '2026-10-19T03:00:00.000Z');
  // A time already past today is tomorrow's.
  assert.equal(resetAt('resets 2:10pm (America/Denver)', now).toISOString(), '2026-10-19T20:10:00.000Z');
  // A dated (weekly) reset.
  assert.equal(resetAt('You have hit your weekly limit · resets Oct 21, 5am (America/Denver)', now).toISOString(), '2026-10-21T11:00:00.000Z');
  assert.equal(resetAt('resets 12:30am (UTC)', now).toISOString(), '2026-10-19T00:30:00.000Z');
  assert.equal(resetAt('usage limit reached', now), null, 'no time in the message');
  assert.equal(resetAt('resets 4:40pm (Not/AZone)', now), null);
});

test('--models writes the roles into the case repo config, replacing any models block, and refuses unknown roles or dated ids', () => {
  const { withModels } = require('../scripts/e2e-steps');
  const cfg = 'version: 1\nkit: book\nmodels:\n  check: haiku\nverify:\n  repair_cap: 3\n';
  assert.equal(withModels(cfg, 'implement=opus,check=opus'), 'version: 1\nkit: book\nverify:\n  repair_cap: 3\nmodels:\n  implement: opus\n  check: opus\n');
  assert.equal(withModels('version: 1\n', null), 'version: 1\n');
  assert.throws(() => withModels(cfg, 'drafter=opus'), /role/);
  assert.throws(() => withModels(cfg, 'implement=claude-opus-5-5'), /alias/);
});

test('--efforts writes an effort block the same way, levels only', () => {
  const { withEfforts } = require('../scripts/e2e-steps');
  assert.equal(withEfforts('version: 1\n', 'implement=max,check=max'), 'version: 1\neffort:\n  implement: max\n  check: max\n');
  assert.throws(() => withEfforts('version: 1\n', 'implement=ultra'), /level/);
});

test('continueArgs: a continued case keeps every setting flag; only the runner-level ones are dropped', () => {
  const { continueArgs } = require('../scripts/e2e-steps');
  // A shakedown's continuation lost --model (taken as --auto-continue's value) and ran "sonnet" as a case.
  const args = ['book-e2e', '--keep', '--auto-continue', '--model', 'sonnet', '--models', 'check=opus', '--log', 'x.jsonl', '--json', 'y.json', '--label', 'lean'];
  assert.deepEqual(continueArgs(args, ['book-e2e']), ['--keep', '--model', 'sonnet', '--models', 'check=opus', '--label', 'lean']);
  assert.deepEqual(continueArgs(['a', '--parallel', '2', '--runs', '3', '--max-waits', '5', '--effort', 'high'], ['a']), ['--effort', 'high']);
});
