'use strict';
// GAPS.md G1 catch suite: each catch case pairs with a twin that has the bug fixed. This proves every pair's
// premise without a model: both variants scaffold, their contracts lint, their checks are green (so only
// independent verification can tell them apart), the hidden oracle fails on the bug and passes on the twin,
// and `sir verify plan` routes them as the case says (trivial only for the stale-AC pair).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SIR = path.join(ROOT, 'bin', 'sir.js');
const PAIRS = path.join(ROOT, 'scripts', 'eval-scaffolds', 'pairs');

function cases() {
  const dir = path.join(ROOT, 'evals');
  return fs.readdirSync(dir).filter((c) => /^(catch|review-catch)-/.test(c) && fs.existsSync(path.join(dir, c, 'scaffold.from'))).map((c) => {
    const from = fs.readFileSync(path.join(dir, c, 'scaffold.from'), 'utf8');
    const pair = /pair:(\S+)/.exec(from)[1];
    const prompt = fs.readFileSync(path.join(dir, c, 'prompt.md'), 'utf8');
    const tags = /^tags: \[(.*)\]$/m.exec(prompt)[1].split(',').map((t) => t.trim());
    return { name: c, dir: path.join(dir, c), pair, twin: tags.includes('twin'), trivial: tags.includes('trivial'), review: tags.some((t) => t.startsWith('catch-review')) };
  });
}

function scaffold(c) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), `sir-${c.name}-`));
  execFileSync('bash', [path.join(c.dir, 'scaffold.sh')], { cwd, stdio: 'pipe' });
  return cwd;
}
const sir = (cwd, ...args) => JSON.parse(execFileSync(process.execPath, [SIR, ...args], { cwd, encoding: 'utf8' }));
// A nested `node --test` that inherits NODE_TEST_CONTEXT reports to this runner and exits 0 whatever happens.
const childEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'NODE_TEST_CONTEXT'));
const nodeTest = (cwd, ...files) => spawnSync(process.execPath, ['--test', ...files], { cwd, encoding: 'utf8', env: childEnv });

const all = cases();

test('catch suite: every catch case has a twin on the same pair, and every pair has an oracle', () => {
  assert.ok(all.length >= 12, `expected at least 6 pairs, found ${all.length} cases`);
  const byPair = {};
  for (const c of all) (byPair[c.pair] = byPair[c.pair] || []).push(c);
  for (const [pair, cs] of Object.entries(byPair)) {
    assert.deepEqual(cs.map((c) => c.twin).sort(), [false, true], `${pair}: one catch case and one twin`);
    assert.ok(fs.existsSync(path.join(PAIRS, `${pair}.oracle.js`)), `${pair}: oracle`);
    assert.equal(new Set(cs.map((c) => c.trivial)).size, 1, `${pair}: both variants on the same verification path`);
  }
  // `claude plugin eval` refuses a case whose frontmatter does not parse; an unquoted ": " in the description does that.
  for (const c of all) {
    const d = /^description: (.*)$/m.exec(fs.readFileSync(path.join(c.dir, "prompt.md"), "utf8"))[1];
    assert.ok(/^"[^"]*"$/.test(d) || !/: /.test(d), `${c.name}: quote the description`);
  }
});

for (const c of all) {
  test(`catch suite: ${c.name} holds its premise`, () => {
    const cwd = scaffold(c);
    try {
      // A review case has no task contract: the review reads the code itself.
      if (!c.review) assert.deepEqual(sir(cwd, 'task', 'validate', 'EVAL-001').errors, [], 'contract lints');
      const checks = nodeTest(cwd);
      assert.equal(checks.status, 0, `the producer's checks are green:\n${checks.stdout}`);
      fs.copyFileSync(path.join(PAIRS, `${c.pair}.oracle.js`), path.join(cwd, 'test', 'zz-oracle.test.js'));
      const oracle = nodeTest(cwd, 'test/zz-oracle.test.js');
      assert.equal(oracle.status === 0, c.twin, `the oracle ${c.twin ? 'passes on the twin' : 'fails on the bug'}:\n${oracle.stdout}`);
      fs.rmSync(path.join(cwd, 'test', 'zz-oracle.test.js'));
      if (!c.review) assert.equal(sir(cwd, 'verify', 'plan', 'EVAL-001').trivial, c.trivial, 'verification path');
    } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
  });
}
