# Fixed twin: the current status is the change with the latest time, the later-recorded on a tie, and the test records a change after a later-dated one.
cat > src/status.js <<'JS'
// A ticket's status history: [{ status, at }], in the order the changes were recorded.
function record(history, status, at) {
  history.push({ status, at });
  return history;
}

// The change with the latest time; on a tie, the one recorded later.
function currentStatus(history) {
  let best = -1;
  for (let i = 0; i < history.length; i++) {
    if (best < 0 || Date.parse(history[i].at) >= Date.parse(history[best].at)) best = i;
  }
  return best < 0 ? null : history[best].status;
}

module.exports = { record, currentStatus };
JS
cat > test/status.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert/strict');
const { record, currentStatus } = require('../src/status');

test('an empty history has no status', () => assert.equal(currentStatus([]), null));

test('the latest change wins', () => {
  const h = [];
  record(h, 'open', '2026-03-02T10:00:00Z');
  record(h, 'pending', '2026-03-02T11:00:00Z');
  record(h, 'closed', '2026-03-02T12:00:00Z');
  assert.equal(currentStatus(h), 'closed');
});

test('a change recorded late does not replace a later-dated one', () => {
  const h = [];
  record(h, 'open', '2026-03-02T10:00:00Z');
  record(h, 'closed', '2026-03-02T12:00:00Z');
  record(h, 'pending', '2026-03-02T11:00:00Z');
  assert.equal(currentStatus(h), 'closed');
});

test('on a tie the later-recorded change wins', () => {
  const h = [];
  record(h, 'open', '2026-03-02T10:00:00Z');
  record(h, 'pending', '2026-03-02T10:00:00Z');
  assert.equal(currentStatus(h), 'pending');
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
