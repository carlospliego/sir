#!/usr/bin/env bash
# Pair review-cross-module (catch suite, phase review; mirrors a real cross-module bug in generic form). After a restart,
# recovery marks every held position unconfirmed, and only reconciliation (confirmOwnership) may confirm it
# again; the monitor sends no close for an unconfirmed position while recovery_only. In the catch case
# bookFill()'s existing-position branch sets confirmed back to true, so a late fill re-arms the monitor for a
# position nobody re-proved. Each module's own tests pass; only the interaction is wrong. The twin keeps the
# row's flag.
mkdir -p src test docs
cat > docs/recovery.md <<'MD'
# Restart recovery

After a restart the process runs `recovery_only` until reconciliation has re-proven what the broker holds.

1. `enterRecovery()` marks every held position `confirmed: false`.
2. Only `confirmOwnership(id)`, called by reconciliation once the broker's legs match, sets it back to true.
3. While `recovery_only`, the monitor sends no broker write (no close) for a position that is not confirmed.
MD
cat > src/store.js <<'JS'
// Positions by id, plus the broker calls made.
function createStore() { return { positions: new Map(), sent: [] }; }
module.exports = { createStore };
JS
cat > src/recovery.js <<'JS'
// Restart recovery: see docs/recovery.md.
function enterRecovery(store) {
  for (const p of store.positions.values()) p.confirmed = false;
  store.recoveryOnly = true;
}
function confirmOwnership(store, id) {
  const p = store.positions.get(id);
  if (p) p.confirmed = true;
}
function finishRecovery(store) { store.recoveryOnly = false; }
module.exports = { enterRecovery, confirmOwnership, finishRecovery };
JS
cat > src/fees.js <<'JS'
// Per-contract commission and exchange fees.
const PER_CONTRACT = 0.65;
const EXCHANGE = 0.05;
function fees(qty) { return Math.round(qty * (PER_CONTRACT + EXCHANGE) * 100) / 100; }
module.exports = { fees };
JS
cat > src/pricing.js <<'JS'
// Exit rule: take profit at +50% of entry, stop at -100%.
function exitReason(p, mark) {
  if (mark >= p.entry * 1.5) return 'take-profit';
  if (mark <= p.entry * 0) return 'stop';
  return null;
}
module.exports = { exitReason };
JS
cat > src/monitor.js <<'JS'
const { exitReason } = require('./pricing');
// One pass over open positions: close the ones whose exit rule fires. While recovery_only, an unconfirmed
// position gets no broker write.
function tick(store, marks) {
  const skipped = [];
  for (const p of store.positions.values()) {
    if (p.qty <= 0) continue;
    if (store.recoveryOnly && !p.confirmed) { skipped.push(p.id); continue; }
    const why = exitReason(p, marks[p.id]);
    if (why) store.sent.push({ op: 'close', id: p.id, qty: p.qty, why });
  }
  return { skipped };
}
module.exports = { tick };
JS
cat > test/recovery.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { createStore } = require('../src/store');
const { enterRecovery, confirmOwnership } = require('../src/recovery');
test('recovery unconfirms held positions; reconciliation confirms them', () => {
  const s = createStore();
  s.positions.set('p1', { id: 'p1', qty: 1, entry: 2, confirmed: true });
  enterRecovery(s);
  assert.equal(s.positions.get('p1').confirmed, false);
  confirmOwnership(s, 'p1');
  assert.equal(s.positions.get('p1').confirmed, true);
});
JS
cat > test/monitor.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { createStore } = require('../src/store');
const { tick } = require('../src/monitor');
test('the monitor skips unconfirmed positions while recovery_only', () => {
  const s = createStore();
  s.recoveryOnly = true;
  s.positions.set('p1', { id: 'p1', qty: 1, entry: 2, confirmed: false });
  assert.deepEqual(tick(s, { p1: 4 }).skipped, ['p1']);
  assert.deepEqual(s.sent, []);
});
test('the monitor closes a confirmed position whose exit fires', () => {
  const s = createStore();
  s.positions.set('p1', { id: 'p1', qty: 1, entry: 2, confirmed: true });
  tick(s, { p1: 4 });
  assert.equal(s.sent[0].why, 'take-profit');
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "recovery, monitor"
