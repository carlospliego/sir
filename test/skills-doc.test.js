'use strict';
// GAPS.md G18: docs/skills.md says, for each skill, its tools, agents, hand-offs and sir commands, generated from
// the skill files; it fails when it drifts from them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const gen = require('../scripts/gen-skills-doc');

test('skills doc: generated, current, and it reads agents and commands through shared references', () => {
  assert.equal(fs.readFileSync(path.join(__dirname, '..', 'docs', 'skills.md'), 'utf8'), gen.render(), 'run node scripts/gen-skills-doc.js');
  const d = gen.describe('do');
  for (const a of ['surveyor', 'implementer', 'ac-verifier', 'ac-refuter']) assert.ok(d.agents.includes(a), a);
  for (const c of ['task begin', 'task finish', 'verify record']) assert.ok(d.commands.includes(c), c);
  assert.ok(d.tools.some((t) => t.startsWith('Bash(node')));
  assert.ok(require('../package.json').scripts.lint.includes('gen-skills-doc.js --check'));
});
