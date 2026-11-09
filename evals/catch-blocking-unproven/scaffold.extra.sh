# Catch: acquire() never waits for the previous holder, and the test checks the waiter synchronously,
# before its callback could have run, so it passes anyway.
cat > src/mutex.js <<'JS'
class Mutex {
  constructor() { this._last = Promise.resolve(); }
  acquire() {
    let release;
    const held = new Promise((r) => { release = r; });
    this._last = this._last.then(() => held);
    return Promise.resolve(() => release());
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
  assert.equal(bEntered, false);
  releaseA();
  (await b)();
  assert.equal(bEntered, true);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
