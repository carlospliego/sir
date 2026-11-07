'use strict';
// SPEC.md and SPEC-v3.md are the source of truth (CLAUDE.md): every place they describe multi-task
// /sir:do or the implementer agent carries the dated removal note, placed right after what was removed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./helpers');

const NOTE = '(Removed 2026-11-06 by hands-off-prereqs: tasks run one at a time.)';
const lines = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').map((text, i) => ({ f, n: i + 1, text }));

test('SPEC.md: lines about multi-task runs and `do <ID…>` carry the dated removal note', () => {
  const hits = lines('SPEC.md').filter((l) => /multi-task|Multi-ID|`do <ID…>`/.test(l.text));
  assert.ok(hits.length >= 2, 'the multi-task and do <ID…> lines are still there, with their note');
  for (const l of hits) {
    if (/multi-task/.test(l.text)) assert.match(l.text, /multi-task runs \(Removed 2026-11-06/, `${l.f}:${l.n}`);
    if (/Multi-ID/.test(l.text)) assert.match(l.text, /structured returns\. \(Removed 2026-11-06/, `${l.f}:${l.n}`);
    if (/`do <ID…>`/.test(l.text)) assert.match(l.text, /`do <ID…>` \(Removed 2026-11-06/, `${l.f}:${l.n}`);
  }
});

test('SPEC.md and SPEC-v3.md: each implementer removal note sits directly after the word implementer', () => {
  const all = [...lines('SPEC.md'), ...lines('SPEC-v3.md')];
  // The implementer agent (not the "implement" model tier).
  const agent = all.filter((l) => /sir:implementer|`implementer`|surveyor\/implementer|implementer framing|the implementer \(/.test(l.text));
  assert.ok(agent.length >= 4, `found ${agent.length} implementer mentions`);
  for (const l of agent) {
    assert.ok(l.text.includes(NOTE), `${l.f}:${l.n} has the note`);
    assert.match(l.text, /implementer`? \(Removed 2026-11-06 by hands-off-prereqs: tasks run one at a time\.\)/, `${l.f}:${l.n}: the note follows "implementer"`);
  }
  for (const l of all.filter((x) => x.text.includes(NOTE) && /implementer/.test(x.text))) {
    const i = l.text.indexOf(NOTE);
    assert.match(l.text.slice(0, i), /implementer`? $/, `${l.f}:${l.n}: nothing between implementer and its note`);
  }
});
