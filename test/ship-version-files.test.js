'use strict';
// A Claude Code marketplace.json keeps the version on its plugin entries, not at the top level. sir's
// own release bump wrote a new top-level "version" and left the plugin entry at the old one.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { tmpdir } = require('./helpers');
const ship = require('../lib/ship');

const market = (v) => JSON.stringify({ name: 'm', owner: { name: 'o' }, plugins: [{ name: 'p', source: './', version: v }] }, null, 2) + '\n';

test('readVersion reads a marketplace.json plugin entry version', () => {
  const dir = tmpdir();
  fs.mkdirSync(path.join(dir, '.claude-plugin'));
  fs.writeFileSync(path.join(dir, '.claude-plugin/marketplace.json'), market('1.2.3'));
  assert.deepEqual(ship.readVersion(dir, '.claude-plugin/marketplace.json'), { file: '.claude-plugin/marketplace.json', version: '1.2.3' });
});

test('writeVersion bumps the marketplace.json plugin entries and adds no top-level version', () => {
  const dir = tmpdir();
  fs.mkdirSync(path.join(dir, '.claude-plugin'));
  const f = '.claude-plugin/marketplace.json';
  fs.writeFileSync(path.join(dir, f), market('1.2.3'));
  assert.equal(ship.writeVersion(dir, f, '1.3.0'), true);
  const obj = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  assert.equal(obj.version, undefined);
  assert.equal(obj.plugins[0].version, '1.3.0');
  assert.equal(fs.readFileSync(path.join(dir, f), 'utf8'), market('1.3.0'));
});

test('a JSON file with a top-level version still uses it', () => {
  const dir = tmpdir();
  fs.writeFileSync(path.join(dir, 'package.json'), '{\n  "name": "x",\n  "version": "0.1.0"\n}\n');
  assert.equal(ship.readVersion(dir, 'package.json').version, '0.1.0');
  ship.writeVersion(dir, 'package.json', '0.2.0');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version, '0.2.0');
});
