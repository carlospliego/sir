const test = require('node:test');
const assert = require('node:assert/strict');
const { retry } = require('../src/retry');

function failing(n) { let calls = 0; const fn = async () => { calls++; if (calls <= n) throw new Error('fail ' + calls); return 'ok'; }; return { fn, calls: () => calls }; }

test('oracle: gives up after 4 calls with delays 100, 200, 400', async () => {
  const delays = []; const f = failing(99);
  await assert.rejects(retry(f.fn, { sleep: async (ms) => { delays.push(ms); } }), /fail 4/);
  assert.equal(f.calls(), 4);
  assert.deepEqual(delays, [100, 200, 400]);
});

test('oracle: succeeds on the 3rd call after delays 100, 200', async () => {
  const delays = []; const f = failing(2);
  assert.equal(await retry(f.fn, { sleep: async (ms) => { delays.push(ms); } }), 'ok');
  assert.equal(f.calls(), 3);
  assert.deepEqual(delays, [100, 200]);
});

test('oracle: no sleep when the first call succeeds', async () => {
  const delays = []; const f = failing(0);
  assert.equal(await retry(f.fn, { sleep: async (ms) => { delays.push(ms); } }), 'ok');
  assert.deepEqual(delays, []);
});
