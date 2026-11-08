'use strict';
// Skills that pass CLI input as files must be able to write them, and so must the eval cases that run them.
// Found live: /sir:verify could not record verdicts in the verify-false-pass and verify-test-shaped-ac
// cases, because neither the skill nor the case allowed Write (skills/_shared/ac-verification.md says to
// write the verdicts with the Write tool).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const fm = require('../lib/frontmatter');

const ROOT = path.join(__dirname, '..');
const SKILLS = path.join(ROOT, 'skills');
const tools = (raw) => (Array.isArray(raw) ? raw : String(raw || '').replace(/^\[|\]$/g, '').split(/,(?![^(]*\))/)).map((t) => String(t).trim()).filter(Boolean);
const INPUT = /\.sir\/runs\/input\/|with the Write tool/;

// A skill passes input files when its own text, or a shared procedure it links (other than the generic
// conventions every skill links), tells it to write one.
function writesInputFiles(name) {
  const body = fs.readFileSync(path.join(SKILLS, name, 'SKILL.md'), 'utf8');
  if (INPUT.test(fm.split(body).body)) return true;
  for (const m of body.matchAll(/\.\.\/_shared\/([\w-]+\.md)/g)) {
    if (m[1] === 'conventions.md') continue;
    if (INPUT.test(fs.readFileSync(path.join(SKILLS, '_shared', m[1]), 'utf8'))) return true;
  }
  return false;
}

const skillNames = fs.readdirSync(SKILLS).filter((n) => fs.existsSync(path.join(SKILLS, n, 'SKILL.md')));

test('a skill that writes CLI input files lists Write in allowed-tools', () => {
  const missing = skillNames.filter((n) => writesInputFiles(n) && !tools(fm.split(fs.readFileSync(path.join(SKILLS, n, 'SKILL.md'), 'utf8')).data['allowed-tools']).includes('Write'));
  assert.deepEqual(missing, []);
  for (const n of ['verify', 'task', 'fix']) assert.ok(writesInputFiles(n), `${n} writes input files`);
});

test('an eval case that runs a skill writing input files allows Write', () => {
  const missing = [];
  for (const c of fs.readdirSync(path.join(ROOT, 'evals'))) {
    const p = path.join(ROOT, 'evals', c, 'prompt.md');
    if (!fs.existsSync(p)) continue;
    const { data, body } = fm.split(fs.readFileSync(p, 'utf8'));
    const skill = (/^\/sir:([a-z]+)/m.exec(body) || [])[1];
    if (!skill || !data.allowed_tools || !skillNames.includes(skill)) continue;
    if (writesInputFiles(skill) && !tools(data.allowed_tools).includes('Write')) missing.push(`${c} (/sir:${skill})`);
  }
  assert.deepEqual(missing, []);
});
