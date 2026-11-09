// Ground truth for pair catch-param: the invariant after every exported scenario.
const test = require('node:test');
const assert = require('node:assert');
const scenarios = require('./scenarios');

for (const [name, run] of Object.entries(scenarios)) {
  test(`oracle: invariant after ${name}`, () => {
    const a = run();
    assert.equal(a.cash + a.reserved, a.total);
  });
}
