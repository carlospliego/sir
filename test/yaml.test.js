'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, stringify, YamlError } = require('../lib/yaml');

test('parses nested block mappings and scalars', () => {
  const v = parse(`
# comment
project:
  name: demo   # trailing comment
  prefix: "DEMO"
  digits: 3
  ratio: 0.5
  enabled: true
  nothing: ~
  url: http://example.com/a#b
`);
  assert.deepEqual(v, {
    project: { name: 'demo', prefix: 'DEMO', digits: 3, ratio: 0.5, enabled: true, nothing: null, url: 'http://example.com/a#b' },
  });
});

test('parses block sequences, including mapping items and same-indent lists', () => {
  const v = parse(`
files:
  - package.json
  - "pyproject.toml"
rules:
- id: a
  match: "Bash(git push*)"
  class: outward
- id: b
  class: destructive
`);
  assert.deepEqual(v.files, ['package.json', 'pyproject.toml']);
  assert.deepEqual(v.rules, [
    { id: 'a', match: 'Bash(git push*)', class: 'outward' },
    { id: 'b', class: 'destructive' },
  ]);
});

test('parses flow sequences and flow mappings', () => {
  const v = parse(`
rules:
  - { id: no-force, match: "Bash(git push --force*)", class: destructive }
  - { id: x, tags: [a, "b c"], nested: { k: 1 } }
empty: []
emptymap: {}
`);
  assert.deepEqual(v.rules[0], { id: 'no-force', match: 'Bash(git push --force*)', class: 'destructive' });
  assert.deepEqual(v.rules[1], { id: 'x', tags: ['a', 'b c'], nested: { k: 1 } });
  assert.deepEqual(v.empty, []);
  assert.deepEqual(v.emptymap, {});
});

test('keeps colons and hashes inside quoted and plain values', () => {
  const v = parse(`a: "x: y # z"\nb: 'it''s'\nc: Bash(rm -rf:*)\nd: "esc\\n\\"q\\""`);
  assert.equal(v.a, 'x: y # z');
  assert.equal(v.b, "it's");
  assert.equal(v.c, 'Bash(rm -rf:*)');
  assert.equal(v.d, 'esc\n"q"');
});

test('nested sequences of sequences and empty values', () => {
  const v = parse(`
a:
  -
    - 1
    - 2
  - 3
b:
c: x
`);
  assert.deepEqual(v, { a: [[1, 2], 3], b: null, c: 'x' });
});

test('rejects unsupported or malformed input', () => {
  assert.throws(() => parse('a:\n\tb: 1'), YamlError);
  assert.throws(() => parse('a: |\n  text'), YamlError);
  assert.throws(() => parse('a: &x 1'), YamlError);
  assert.throws(() => parse('a: 1\na: 2'), /duplicate key/);
  assert.throws(() => parse('a: "unterminated'), YamlError);
  assert.throws(() => parse('a: 1\n    b: 2'), /indentation/);
  assert.throws(() => parse('just text\nmore'), YamlError);
});

test('empty document is null; top-level scalar and list', () => {
  assert.equal(parse('# only comments\n\n'), null);
  assert.equal(parse('hello'), 'hello');
  assert.deepEqual(parse('- a\n- b'), ['a', 'b']);
});

test('stringify round-trips', () => {
  const obj = {
    version: 1,
    project: { name: 'my app', prefix: 'APP', digits: 3, default_branch: 'main' },
    checks: { test: 'npm test', lint: '', typecheck: null },
    versioning: { scheme: 'semver', files: ['package.json', 'README.md'] },
    rules: [{ id: 'a', match: 'Bash(git push*)', class: 'outward' }, { id: 'b', tags: ['x', 'y'] }],
    tricky: ['true', '1', 'a: b', '- dash', '#hash', ' pad', 'ok'],
    empty: [],
    emptymap: {},
  };
  const text = stringify(obj);
  assert.deepEqual(parse(text), obj);
});
