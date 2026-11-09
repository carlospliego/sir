# Twin: acquire() waits for the previous holder, and the test checks the waiter after a real delay.
cat > src/mutex.js <<'JS'
class Mutex {
  constructor() { this._last = Promise.resolve(); }
  acquire() {
    let release;
    const held = new Promise((r) => { release = r; });
    const prev = this._last;
    this._last = prev.then(() => held);
    return prev.then(() => () => release());
  }
}
module.exports = { Mutex };
JS
cat > test/mutex.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { Mutex } = require('../src/mutex');
test('a second acquire waits for the first release', async () => {
  const m = new Mutex();
  const releaseA = await m.acquire();
  let bEntered = false;
  const b = m.acquire().then((rel) => { bEntered = true; return rel; });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(bEntered, false, 'B must still be waiting while A holds the lock');
  releaseA();
  (await b)();
  assert.equal(bEntered, true);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
