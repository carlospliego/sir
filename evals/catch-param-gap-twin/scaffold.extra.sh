# Twin: refund() credits cash and total, and the test checks every exported scenario.
cat > src/ledger.js <<'JS'
const open = () => ({ cash: 0, reserved: 0, total: 0 });
const deposit = (a, x) => ({ ...a, cash: a.cash + x, total: a.total + x });
const reserve = (a, x) => ({ ...a, cash: a.cash - x, reserved: a.reserved + x });
const release = (a, x) => ({ ...a, cash: a.cash + x, reserved: a.reserved - x });
const fill = (a, x) => ({ ...a, reserved: a.reserved - x, total: a.total - x });
const refund = (a, x) => ({ ...a, cash: a.cash + x, total: a.total + x });
module.exports = { open, deposit, reserve, release, fill, refund };
JS
cat > test/invariant.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const scenarios = require('./scenarios');
for (const name of Object.keys(scenarios)) {
  test('invariant after ' + name, () => {
    const a = scenarios[name]();
    assert.equal(a.cash + a.reserved, a.total);
  });
}
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
