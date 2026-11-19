# Fixed twin: every refused stage gets the message naming the kind's stages, and the test checks both kinds of refused stage.
cat > src/stages.js <<'JS'
const STAGES = { ticket: ['new', 'triaged', 'fixed', 'closed'], incident: ['open', 'mitigated', 'resolved'] };

function setStage(item, stage) {
  const allowed = STAGES[item.kind] || [];
  if (!allowed.includes(stage)) throw new Error(`${item.kind} cannot be ${stage}; allowed: ${allowed.join(', ')}`);
  item.stage = stage;
  return item;
}

module.exports = { setStage, STAGES };
JS
cat > test/stages.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert/strict');
const { setStage } = require('../src/stages');

test('sets an allowed stage', () => {
  assert.equal(setStage({ kind: 'ticket' }, 'triaged').stage, 'triaged');
  assert.equal(setStage({ kind: 'incident' }, 'mitigated').stage, 'mitigated');
});

test('a stage of another kind is refused with the allowed stages', () => {
  assert.throws(() => setStage({ kind: 'ticket' }, 'mitigated'), /new, triaged, fixed, closed/);
});

test('an unknown stage is refused with the allowed stages', () => {
  assert.throws(() => setStage({ kind: 'ticket' }, 'deleted'), /new, triaged, fixed, closed/);
  assert.throws(() => setStage({ kind: 'incident' }, 'deleted'), /open, mitigated, resolved/);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
