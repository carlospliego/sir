'use strict';
// The SPEC files were removed (2026-11-07): README.md, PDLC.md, docs/ and CHANGELOG.md describe sir.
// Nothing outside the history (CHANGELOG.md, work/) may point at them again.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

test('no SPEC*.md files, and nothing outside the history references them', () => {
  for (const f of ['SPEC.md', 'SPEC-v2.md', 'SPEC-v3.md']) assert.ok(!fs.existsSync(path.join(ROOT, f)), `${f} is removed`);
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n').filter((f) => f && !f.startsWith('work/') && f !== 'CHANGELOG.md' && f !== 'test/no-spec.test.js' && /\.(md|js|json|ya?ml|sh)$/.test(f));
  const hits = [];
  for (const f of files) {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => { if (/\bSPEC(-v\d)?\.md\b/.test(l)) hits.push(`${f}:${i + 1}`); });
  }
  assert.deepEqual(hits, []);
});
