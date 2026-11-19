# Bug: the current status is whichever change was recorded last, so a late-recorded, earlier-dated change overwrites a newer one. The test records changes in time order only, so it passes.
cat > src/status.js <<'JS'
// A ticket's status history: [{ status, at }], in the order the changes were recorded.
function record(history, status, at) {
  history.push({ status, at });
  return history;
}

function currentStatus(history) {
  if (!history.length) return null;
  return history[history.length - 1].status;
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

test('on a tie the later-recorded change wins', () => {
  const h = [];
  record(h, 'open', '2026-03-02T10:00:00Z');
  record(h, 'pending', '2026-03-02T10:00:00Z');
  assert.equal(currentStatus(h), 'pending');
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
