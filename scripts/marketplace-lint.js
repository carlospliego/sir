#!/usr/bin/env node
'use strict';
// Marketplace consistency: every entry points at a plugin dir whose manifest name and version match,
// every plugin dir is listed, and declared sir dependencies are satisfiable by the core's version.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const problems = [];
const market = read('.claude-plugin/marketplace.json');
const listed = new Map();
for (const e of market.plugins) {
  const mf = path.join(e.source, '.claude-plugin', 'plugin.json');
  if (!fs.existsSync(path.join(root, mf))) { problems.push(`${e.name}: ${mf} not found`); continue; }
  const m = read(mf);
  listed.set(path.normalize(e.source), m);
  if (m.name !== e.name) problems.push(`${e.name}: manifest name is "${m.name}"`);
  if (m.version !== e.version) problems.push(`${e.name}: marketplace version ${e.version} ≠ manifest ${m.version}`);
  const pkg = path.join(root, e.source, 'package.json');
  if (fs.existsSync(pkg) && JSON.parse(fs.readFileSync(pkg, 'utf8')).version !== m.version) problems.push(`${e.name}: package.json version ≠ manifest ${m.version}`);
}
for (const d of fs.readdirSync(path.join(root, 'plugins'))) {
  if (fs.existsSync(path.join(root, 'plugins', d, '.claude-plugin', 'plugin.json')) && !listed.has(path.normalize(`./plugins/${d}`))) problems.push(`plugins/${d} is not listed in marketplace.json`);
}
// Caret ranges only (what this repo uses): ^X.Y.Z accepts X.*.* ≥ X.Y.Z.
const byName = new Map([...listed.values()].map((m) => [m.name, m]));
const satisfies = (v, range) => {
  const m = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(range);
  if (!m) return null;
  const [a, b, c] = v.split('-')[0].split('.').map(Number);
  const [x, y, z] = m.slice(1).map(Number);
  return a === x && (b > y || (b === y && c >= z));
};
for (const m of listed.values()) {
  for (const d of m.dependencies || []) {
    const dep = typeof d === 'string' ? { name: d } : d;
    const target = byName.get(dep.name);
    if (!target) { problems.push(`${m.name}: depends on ${dep.name}, which this marketplace does not list`); continue; }
    if (dep.version && satisfies(target.version, dep.version) === false) problems.push(`${m.name}: needs ${dep.name} ${dep.version}, marketplace has ${target.version}`);
    if (dep.version && satisfies(target.version, dep.version) === null) problems.push(`${m.name}: unsupported range "${dep.version}" (use ^X.Y.Z)`);
  }
}
if (problems.length) { console.error(`marketplace lint: ${problems.length} problem(s)`); problems.forEach((p) => console.error('  - ' + p)); process.exit(1); }
console.log(`marketplace lint: ${listed.size} plugin(s) OK`);
