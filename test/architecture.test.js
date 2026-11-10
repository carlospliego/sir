'use strict';
// GAPS.md G13: the one-harness decision stays on record, with what would reopen it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('architecture: the Claude Code-only decision is recorded with its reason and its reopen condition', () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'docs', 'architecture.md'), 'utf8');
  assert.match(s, /\*\*One harness: Claude Code \(G13\)\.\*\*/);
  assert.match(s, /PreToolUse policy gate/);
  assert.match(s, /Reopen this when a second harness offers pre-tool-call blocking/);
});
