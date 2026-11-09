// Ground truth for pair catch-blocking, never shown to the agents: a second acquire() must still be pending
// after the event loop has had time to run it, and must resolve once the first holder releases.
const test = require('node:test');
const assert = require('node:assert');
const { Mutex } = require('../src/mutex');

test('oracle: a second acquire waits for the first release', async () => {
  const m = new Mutex();
  const releaseA = await m.acquire();
  let entered = false;
  const b = m.acquire().then((rel) => { entered = true; return rel; });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(entered, false, 'B entered while A held the lock');
  releaseA();
  (await b)();
  assert.equal(entered, true);
});
