'use strict';
// GAPS.md G16: live cases and LLM graders run in sessions that load none of the user's own plugins or hooks
// (user settings), so a result does not depend on whose machine runs it. Found while building the benchmark:
// a default headless session here loaded 8 user plugins, hooks included.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'e2e.js'), 'utf8');

test('every headless claude session scripts/e2e.js starts skips user settings', () => {
  const calls = [...src.matchAll(/spawnSync\('claude',\s*([^,]+),/g)].map((m) => m[1].trim());
  assert.ok(calls.length >= 2, 'the case session and the LLM judge');
  const sessionArgs = /const claudeArgs = \[([\s\S]*?)\];/.exec(src);
  assert.ok(sessionArgs, 'the case session builds claudeArgs');
  assert.match(sessionArgs[1], /'--setting-sources', 'project,local'/, 'the case session');
  const judge = /const ask = \(m\) => \{[^\n]*/.exec(src);
  assert.ok(judge, 'the LLM judge');
  assert.match(judge[0], /'--setting-sources', 'project,local'/, 'the LLM judge');
});
