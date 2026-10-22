'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { usageLimited } = require('../scripts/e2e-steps');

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

test('a judged file is shown whole (its beginning is kept); only logs are tail-cut', () => {
  const { judgeContent } = require('../scripts/e2e-steps');
  const doc = 'FIRST LINE ' + 'x'.repeat(200000) + ' LAST LINE';
  const shown = judgeContent(doc, { source: 'file', path: 'report.md' });
  assert.ok(shown.text.startsWith('FIRST LINE') && shown.text.endsWith('LAST LINE'));
  const log = judgeContent('START ' + 'y'.repeat(200000), 'trace');
  assert.ok(!log.text.startsWith('START') && log.text.length <= 60000);
  // Past what one judge can read, a file is an error, never silently cut.
  assert.ok(judgeContent('z'.repeat(700000), { source: 'file', path: 'report.md' }).error);
});

test('--models writes the roles into the case repo config, replacing any models block, and refuses unknown roles or dated ids', () => {
  const { withModels } = require('../scripts/e2e-steps');
  const cfg = 'version: 1\nmodels:\n  check: haiku\nverify:\n  repair_cap: 3\n';
  assert.equal(withModels(cfg, 'implement=opus,check=opus'), 'version: 1\nverify:\n  repair_cap: 3\nmodels:\n  implement: opus\n  check: opus\n');
  assert.equal(withModels('version: 1\n', null), 'version: 1\n');
  assert.throws(() => withModels(cfg, 'drafter=opus'), /role/);
  assert.throws(() => withModels(cfg, 'implement=claude-opus-5-5'), /alias/);
});

test('--efforts writes an effort block the same way, levels only', () => {
  const { withEfforts } = require('../scripts/e2e-steps');
  assert.equal(withEfforts('version: 1\n', 'implement=max,check=max'), 'version: 1\neffort:\n  implement: max\n  check: max\n');
  assert.throws(() => withEfforts('version: 1\n', 'implement=ultra'), /level/);
});
