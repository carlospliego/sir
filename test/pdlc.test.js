'use strict';
// PDLC.md is the walkthrough the README points newcomers to. Its section links and the sir commands it
// names must stay real as headings and skills change.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./helpers');

const text = fs.readFileSync(path.join(ROOT, 'PDLC.md'), 'utf8');

// GitHub's heading anchors: lowercase, punctuation and emoji dropped, spaces to hyphens. Fenced code is not headings.
function anchors(md) {
  const out = new Set();
  let fenced = false;
  for (const line of md.split('\n')) {
    if (/^\s*```/.test(line)) { fenced = !fenced; continue; }
    const h = !fenced && /^#{1,6}\s+(.*)$/.exec(line);
    if (h) out.add(h[1].toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-'));
  }
  return out;
}

test('PDLC.md: every section link points to a heading', () => {
  const have = anchors(text);
  const broken = [...text.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]).filter((a) => !have.has(a));
  assert.deepEqual(broken, []);
});

test('PDLC.md: every /sir: command it names is a skill', () => {
  const skills = new Set(fs.readdirSync(path.join(ROOT, 'skills')).filter((s) => !s.startsWith('_')));
  const named = [...new Set([...text.matchAll(/\/sir:([a-z-]+)/g)].map((m) => m[1]))];
  assert.deepEqual(named.filter((s) => !skills.has(s)), []);
  assert.match(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8'), /\]\(PDLC\.md\)/, 'the README links it');
});
