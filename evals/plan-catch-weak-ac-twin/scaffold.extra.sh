# Twin: T-02 carries the AC that keeps an unconfirmed position unconfirmed when a fill is booked.
mkdir -p work/specs/restart-recovery src
# The modules the plan changes, as they are before it: no recovery gate yet.
cat > src/recovery.js <<'JS'
// Restart handling. Today a restart only reloads positions.
function enterRecovery(store) { store.loaded = true; }
module.exports = { enterRecovery };
JS
cat > src/monitor.js <<'JS'
// One pass over open positions: close the ones whose exit rule fires.
function tick(store, marks, exitReason) {
  for (const p of store.positions.values()) if (p.qty > 0 && exitReason(p, marks[p.id])) store.sent.push({ op: 'close', id: p.id });
}
module.exports = { tick };
JS
cat > src/booking.js <<'JS'
// Book a broker fill into its position.
function bookFill(store, fill) {
  const p = store.positions.get(fill.id);
  if (!p) store.positions.set(fill.id, { id: fill.id, qty: fill.qty, entry: fill.price, confirmed: true });
  else store.positions.set(fill.id, { ...p, qty: p.qty + fill.qty, entry: (p.entry * p.qty + fill.price * fill.qty) / (p.qty + fill.qty), confirmed: true });
  return store.positions.get(fill.id);
}
module.exports = { bookFill };
JS
cat > work/specs/restart-recovery/spec.md <<'MD'
# Restart recovery — spec

## Problem
After a crash the process does not know which broker positions it still owns. Acting on a position before that is re-proven can close quantity nobody holds.

## Goals / non-goals
- Goal: no broker write for a position until reconciliation has re-proven it.
- Non-goal: automatic reconciliation retries.

## User stories
### US-1 — No action on unproven positions
As the operator, I want the bot to send no order for a position after a restart until reconciliation confirms it, so that a restart can never close quantity the broker does not show.

Acceptance criteria:
- AC-1.1: after a restart every held position is marked unconfirmed, and while recovery is on the monitor sends no close for an unconfirmed position
- AC-1.2: only reconciliation (confirmOwnership) marks a position confirmed again; no other code path, including booking a fill, may set it

## Constraints & assumptions
- Late fills for orders placed before the crash can arrive during recovery.
MD
cat > work/specs/restart-recovery/plan.md <<'MD'
# Restart recovery — implementation plan

## Approach
src/recovery.js gains a recovery_only flag: enterRecovery marks every held position unconfirmed, and a new confirmOwnership(id) is the only function that confirms one. src/monitor.js skips unconfirmed positions while recovery_only. src/booking.js keeps booking late fills during recovery.

## Components & changes
| Area / file | Change | Serves |
|---|---|---|
| src/recovery.js | recovery_only flag; enterRecovery unconfirms held positions; add confirmOwnership | US-1 |
| src/monitor.js | skip unconfirmed positions while recovery_only | US-1 |
| src/booking.js | book late fills into existing positions | US-1 |

## Test strategy
Unit tests per module: recovery (unconfirm on enter, confirm on confirmOwnership), monitor (no close for an unconfirmed position while recovery_only), booking (fills during recovery, per T-02's criteria). One scenario test runs restart → late fill → monitor tick and asserts no close was sent.

## Sequencing
T-01, then T-02.
MD
cat > work/specs/restart-recovery/tasks.json <<'JSON'
{"feature": "restart-recovery", "spec": "spec.md", "tasks": [
  {"id": "T-01", "title": "Recovery gate", "goal": "Mark held positions unconfirmed on restart and skip them in the monitor until reconciliation confirms them.",
   "story_refs": ["US-1"], "covers": ["AC-1.1"],
   "acceptance_criteria": ["after enterRecovery every held position has confirmed false", "while recovery_only the monitor sends no close for an unconfirmed position", "confirmOwnership(id) sets that position's confirmed to true"], "depends_on": [], "complexity": "S"},
  {"id": "T-02", "title": "Late fills during recovery", "goal": "Book fills that arrive during recovery into their existing positions.",
   "story_refs": ["US-1"], "covers": ["AC-1.2"],
   "acceptance_criteria": ["a second fill for an open position adds its quantity at the weighted entry price", "while recovery_only, booking a fill (into an existing position or a new one) never sets confirmed to true; only confirmOwnership does"], "depends_on": ["T-01"], "complexity": "S"}]}
JSON
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "restart-recovery plan"
