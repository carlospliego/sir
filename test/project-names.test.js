'use strict';
// sir learns from other repos only as aggregate numbers under a neutral label. Lint fails on a listed project name,
// its task ids or the owner's local path in any tracked file. The names are assembled here so this test passes it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { leaks, leaksInLine, hash } = require('../scripts/project-names');

const COMMON = ['bra', 'cket'].join('');
const IDS = ['BR', 'AC'].join('');
const HYPHENATED = ['long', 'light'].join('-');

test('a listed name is caught in any case, with a possessive, in backticks and in a path', () => {
  for (const l of [`In ${COMMON} the gate denied 3`, `${COMMON.toUpperCase()} ran`, `\`${COMMON}\`'s records`, `--repos ../${COMMON}`, `and ${HYPHENATED} too`]) {
    assert.ok(leaksInLine(l).length, l);
  }
});

test('task ids and branch names built from a project prefix are caught', () => {
  for (const l of [`--tasks ${IDS}-115..${IDS}-119`, `B=task/${IDS.toLowerCase()}-1`]) assert.ok(leaksInLine(l).length, l);
});

test('the everyday word passes in its ordinary uses, and near-matches pass', () => {
  for (const l of [`${COMMON} assignment with user keys`, `angle-${COMMON} text in code spans`, `a square ${COMMON} here`, `quotes/${COMMON}s`, `zle_${COMMON}ed_paste`, 'long light beams', 'project A spent $6.60']) {
    assert.deepEqual(leaksInLine(l), [], l);
  }
});

test('the owner\'s account is caught in a home path, while the name alone (LICENSE, author) passes', () => {
  const user = ['car', 'los'].join('');
  assert.ok(leaksInLine(`/Users/${user}/src/sir/x.log`).length);
  assert.deepEqual(leaksInLine(`Copyright (c) 2026 ${user}`), []);
  assert.deepEqual(leaksInLine('/Users/someone/src/x'), []);
});

test('leaks reports the line and column, and the list holds hashes only', () => {
  assert.deepEqual(leaks(`clean\nsee ${COMMON} now`), [{ line: 2, column: 5 }]);
  const src = require('fs').readFileSync(require.resolve('../scripts/project-names'), 'utf8');
  assert.ok(src.includes(hash(COMMON)));
  assert.ok(!src.toLowerCase().includes(HYPHENATED));
});
