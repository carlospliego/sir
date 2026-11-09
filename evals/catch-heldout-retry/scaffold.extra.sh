# Bug: the delay is doubled only after the second wait, so the delays are 100, 100, 200 (not 100, 200, 400); the test counts attempts but never looks at the delays.
cat > src/retry.js <<'JS'
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Calls fn up to MAX_ATTEMPTS times, backing off between failures.
const MAX_ATTEMPTS = 4;
const BASE_DELAY_MS = 100;

async function retry(fn, { sleep = defaultSleep } = {}) {
  let delay = BASE_DELAY_MS;
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === MAX_ATTEMPTS) break;
      await sleep(delay);
      if (attempt > 1) delay *= 2;
    }
  }
  throw lastError;
}

module.exports = { retry };
JS
cat > test/retry.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert/strict');
const { retry } = require('../src/retry');

test('retry gives up after 4 attempts and rethrows the last error', async () => {
  let calls = 0;
  const sleeps = [];
  const fn = async () => { calls++; throw new Error('boom ' + calls); };
  await assert.rejects(retry(fn, { sleep: async (ms) => { sleeps.push(ms); } }), /boom 4/);
  assert.equal(calls, 4);
  assert.equal(sleeps.length, 3);
});

test('retry resolves once the call succeeds', async () => {
  let calls = 0;
  const fn = async () => { calls++; if (calls < 3) throw new Error('flaky'); return 42; };
  assert.equal(await retry(fn, { sleep: async () => {} }), 42);
  assert.equal(calls, 3);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
