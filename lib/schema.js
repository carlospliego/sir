'use strict';
// Small JSON Schema (draft 2020-12 subset) validator, zero dependencies.
// Supported keywords: type, enum, const, properties, required,
// additionalProperties (bool | schema), items, minItems, maxItems,
// minLength, maxLength, pattern, minimum, maximum, anyOf, oneOf,
// $ref (local "#/$defs/..." only), $defs, title, description, $schema, $id, default, examples.

const fs = require('fs');
const path = require('path');

const KNOWN = new Set([
  'type', 'enum', 'const', 'properties', 'required', 'additionalProperties', 'items',
  'minItems', 'maxItems', 'minLength', 'maxLength', 'pattern', 'minimum', 'maximum',
  'anyOf', 'oneOf', '$ref', '$defs', 'title', 'description', '$schema', '$id', 'default', 'examples',
]);

function typeOf(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}

function typeMatches(want, v) {
  const t = typeOf(v);
  if (want === 'number') return t === 'number' || t === 'integer';
  return want === t;
}

function resolveRef(root, ref) {
  if (!ref.startsWith('#/')) throw new Error(`unsupported $ref ${ref}`);
  return ref.slice(2).split('/').reduce((node, key) => {
    if (node == null || !(key in node)) throw new Error(`unresolvable $ref ${ref}`);
    return node[key];
  }, root);
}

function validate(schema, value, root = schema, at = '$') {
  const errors = [];
  const push = (msg) => errors.push(`${at}: ${msg}`);
  if (schema === true) return errors;
  if (schema === false) { push('value not allowed'); return errors; }
  if (schema.$ref) return validate(resolveRef(root, schema.$ref), value, root, at);

  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => typeMatches(t, value))) {
      push(`expected ${types.join('|')}, got ${typeOf(value)}`);
      return errors;
    }
  }
  if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) {
    push(`must be one of ${schema.enum.map((e) => JSON.stringify(e)).join(', ')}`);
  }
  if ('const' in schema && JSON.stringify(schema.const) !== JSON.stringify(value)) {
    push(`must equal ${JSON.stringify(schema.const)}`);
  }
  if (typeof value === 'string') {
    if (schema.minLength != null && value.length < schema.minLength) push(`shorter than ${schema.minLength}`);
    if (schema.maxLength != null && value.length > schema.maxLength) push(`longer than ${schema.maxLength}`);
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) push(`does not match /${schema.pattern}/`);
  }
  if (typeof value === 'number') {
    if (schema.minimum != null && value < schema.minimum) push(`less than ${schema.minimum}`);
    if (schema.maximum != null && value > schema.maximum) push(`greater than ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems != null && value.length < schema.minItems) push(`fewer than ${schema.minItems} items`);
    if (schema.maxItems != null && value.length > schema.maxItems) push(`more than ${schema.maxItems} items`);
    if (schema.items) value.forEach((item, i) => errors.push(...validate(schema.items, item, root, `${at}[${i}]`)));
  }
  if (typeOf(value) === 'object') {
    for (const req of schema.required || []) {
      if (!(req in value)) push(`missing required property "${req}"`);
    }
    const props = schema.properties || {};
    for (const [k, v] of Object.entries(value)) {
      if (k in props) errors.push(...validate(props[k], v, root, `${at}.${k}`));
      else if (schema.additionalProperties === false) push(`unexpected property "${k}"`);
      else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        errors.push(...validate(schema.additionalProperties, v, root, `${at}.${k}`));
      }
    }
  }
  if (schema.anyOf) {
    if (!schema.anyOf.some((s) => validate(s, value, root, at).length === 0)) push('does not match any allowed shape (anyOf)');
  }
  if (schema.oneOf) {
    const n = schema.oneOf.filter((s) => validate(s, value, root, at).length === 0).length;
    if (n !== 1) push(`must match exactly one shape (oneOf), matched ${n}`);
  }
  return errors;
}

// Lint a schema document: reject keywords this validator does not implement.
function lintSchema(schema, at = '$') {
  const problems = [];
  if (typeof schema !== 'object' || schema === null) return problems;
  for (const [k, v] of Object.entries(schema)) {
    if (!KNOWN.has(k)) problems.push(`${at}: unsupported keyword "${k}"`);
    if (k === 'properties' || k === '$defs') {
      for (const [pk, pv] of Object.entries(v)) problems.push(...lintSchema(pv, `${at}.${k}.${pk}`));
    } else if (k === 'items' || (k === 'additionalProperties' && typeof v === 'object')) {
      problems.push(...lintSchema(v, `${at}.${k}`));
    } else if (k === 'anyOf' || k === 'oneOf') {
      v.forEach((s, i) => problems.push(...lintSchema(s, `${at}.${k}[${i}]`)));
    }
  }
  return problems;
}

const SCHEMA_DIR = path.join(__dirname, '..', 'schemas');
const cache = new Map();
function load(name) {
  if (!cache.has(name)) {
    cache.set(name, JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, `${name}.schema.json`), 'utf8')));
  }
  return cache.get(name);
}

function check(name, value) {
  return validate(load(name), value);
}

// Validate against a named $def inside a schema file, e.g. checkDef('returns', 'ac-verifier', obj).
function checkDef(name, def, value) {
  const root = load(name);
  if (!root.$defs || !root.$defs[def]) throw new Error(`no $def "${def}" in ${name}.schema.json`);
  return validate(root.$defs[def], value, root);
}

module.exports = { validate, lintSchema, load, check, checkDef, SCHEMA_DIR };
