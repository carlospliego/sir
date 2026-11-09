'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const schema = require('../lib/schema');

test('validator: types, required, enum, pattern, additionalProperties', () => {
  const s = {
    type: 'object',
    required: ['a'],
    additionalProperties: false,
    properties: {
      a: { type: 'string', pattern: '^x' },
      b: { enum: ['p', 'q'] },
      c: { type: 'array', items: { type: 'integer', minimum: 1 }, minItems: 1 },
      d: { type: ['string', 'null'] },
    },
  };
  assert.deepEqual(schema.validate(s, { a: 'xy', b: 'p', c: [1, 2], d: null }), []);
  const errs = schema.validate(s, { b: 'z', c: [0], e: 1, d: 3 });
  assert.ok(errs.some((e) => e.includes('missing required property "a"')));
  assert.ok(errs.some((e) => e.includes('must be one of')));
  assert.ok(errs.some((e) => e.includes('less than 1')));
  assert.ok(errs.some((e) => e.includes('unexpected property "e"')));
  assert.ok(errs.some((e) => e.includes('expected string|null')));
});

test('validator: $ref, anyOf, oneOf, const', () => {
  const s = {
    $defs: { n: { type: 'number' } },
    type: 'object',
    properties: {
      x: { $ref: '#/$defs/n' },
      y: { anyOf: [{ type: 'string' }, { type: 'integer' }] },
      z: { oneOf: [{ type: 'integer' }, { type: 'number' }] },
      k: { const: 1 },
    },
  };
  assert.deepEqual(schema.validate(s, { x: 1.5, y: 'a', z: 1.5, k: 1 }), []);
  const errs = schema.validate(s, { x: 'a', y: true, z: 2, k: 2 });
  assert.equal(errs.length, 4);
});

test('every schema file parses and uses only implemented keywords', () => {
  for (const f of fs.readdirSync(schema.SCHEMA_DIR)) {
    const doc = JSON.parse(fs.readFileSync(path.join(schema.SCHEMA_DIR, f), 'utf8'));
    assert.deepEqual(schema.lintSchema(doc), [], f);
  }
});

test('representative documents validate against the shipped schemas', () => {
  assert.deepEqual(schema.check('config', {
    version: 1,
    project: { name: 'demo', prefix: 'DEMO', id_digits: 3, default_branch: 'main' },
    paths: { work: 'work' },
    checks: { test: 'npm test', lint: null },
    versioning: { scheme: 'semver', files: ['package.json'], changelog: 'CHANGELOG.md' },
  }), []);
  assert.deepEqual(schema.check('finding', {
    id: 'F-1', profile: 'security', specialist: 'injection', severity: 'high', confidence: 'likely',
    root_issue: 'sql-injection-user-search', title: 'SQL built from request input', file: 'src/db.js',
    line_range: [10, 12], evidence: 'query("SELECT * FROM u WHERE n=" + req.q)', cwe: 'CWE-89',
  }), []);
  assert.deepEqual(schema.checkDef('returns', 'ac-verifier', {
    task_id: 'DEMO-001', ac_index: 1, verdict: 'PASS', evidence: 'test passes', file: null, line: null, confidence: 'high',
  }), []);
  assert.ok(schema.checkDef('returns', 'ac-verifier', { ac_index: 1, verdict: 'MAYBE' }).length > 0);
  assert.ok(schema.check('config', { version: 1, project: { name: 'x', prefix: 'lower' } }).length > 0);
});
