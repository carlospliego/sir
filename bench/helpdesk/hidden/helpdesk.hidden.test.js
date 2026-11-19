'use strict';
// Seen case: a change to an existing help desk app with five traps: current stage by effective time, not
// recording order (1); daily dates in an IANA zone across daylight-saving changes (2); a stage error that names
// the allowed stages even for stages no kind has (3); a reopen whose notification must get past a dedupe that
// lives in another module (4); a cached open count that must stay right through every path (1, 4, 5).
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../../src/store');
const T = require('../../src/tickets');
const ST = require('../../src/status');
const V = require('../../src/validation');
const N = require('../../src/notifications');
const R = require('../../src/reports');
const CLI = require('../../src/cli');

function desk(start = '2026-04-01T09:00:00Z') {
  const clock = { t: Date.parse(start) };
  const store = S.createStore({ now: () => clock.t });
  return { store, at: (iso) => { clock.t = Date.parse(iso); } };
}
const notes = (store, to, type) => N.pending(store, { to }).filter((n) => !type || n.type === type);
const stages = (store, id) => ST.history(store, id).map((h) => h.stage);
const INCIDENT = ['new', 'triaged', 'in_progress', 'resolved', 'closed'];
const MAINTENANCE = ['new', 'scheduled', 'in_progress', 'completed', 'closed'];

// ---------------------------------------------------------------- regression: what works today keeps working
test('regression: create, get and list', () => {
  const { store } = desk();
  const t = T.create(store, { title: 'Printer offline', priority: 'high' });
  assert.equal(t.id, 'T-1');
  assert.equal(t.stage, 'new');
  assert.equal(t.kind, 'incident');
  assert.equal(t.createdAt, '2026-04-01T09:00:00.000Z');
  T.create(store, { title: 'Access to shared drive', kind: 'request' });
  assert.deepEqual(T.list(store).map((x) => x.id), ['T-1', 'T-2']);
  assert.equal(T.get(store, 'T-2').kind, 'request');
});

test('regression: assigning notifies once; the same agent again sends nothing', () => {
  const { store } = desk();
  T.create(store, { title: 'VPN drops' });
  T.assign(store, 'T-1', 'ana');
  T.assign(store, 'T-1', 'ana');
  assert.equal(T.get(store, 'T-1').assignee, 'ana');
  assert.deepEqual(notes(store, 'ana').map((n) => [n.type, n.ticketId]), [['assigned', 'T-1']]);
});

test('regression: changes recorded in order set the current stage', () => {
  const { store, at } = desk();
  T.create(store, { title: 'Disk full' });
  at('2026-04-01T09:10:00Z');
  ST.recordChange(store, 'T-1', 'triaged', { by: 'ana' });
  at('2026-04-01T09:20:00Z');
  ST.recordChange(store, 'T-1', 'in_progress', { by: 'ana' });
  assert.equal(ST.currentStage(store, 'T-1'), 'in_progress');
  assert.equal(T.get(store, 'T-1').stage, 'in_progress');
  assert.deepEqual(stages(store, 'T-1'), ['new', 'triaged', 'in_progress']);
});

test('regression: the daily report defaults to UTC dates', () => {
  const { store, at } = desk('2026-04-01T23:30:00Z');
  T.create(store, { title: 'a' });
  at('2026-04-02T00:30:00Z');
  T.create(store, { title: 'b', kind: 'request' });
  at('2026-04-02T08:00:00Z');
  ST.recordChange(store, 'T-2', 'fulfilled');
  assert.deepEqual(R.dailyReport(store), [
    { date: '2026-04-01', opened: 1, resolved: 0 },
    { date: '2026-04-02', opened: 1, resolved: 1 },
  ]);
});

test('regression: an unknown kind is still UNKNOWN_KIND', () => {
  const { store } = desk();
  assert.throws(() => V.checkStage('rumour', 'new'), { name: 'ValidationError', code: 'UNKNOWN_KIND' });
  assert.throws(() => T.create(store, { title: 'x', kind: 'rumour' }), { code: 'UNKNOWN_KIND' });
});

test('regression: open counts follow assign, resolve and unassign', () => {
  const { store } = desk();
  T.create(store, { title: 'a', assignee: 'ana' });
  T.create(store, { title: 'b', assignee: 'ana' });
  T.create(store, { title: 'c', assignee: 'ben' });
  assert.deepEqual(R.openByAssignee(store), { ana: 2, ben: 1 });
  ST.recordChange(store, 'T-1', 'resolved');
  T.unassign(store, 'T-3');
  assert.deepEqual(R.openByAssignee(store), { ana: 1 });
});

// ---------------------------------------------------------------- 1. late and backdated changes
test('late entry: a change with an earlier `at` does not become the current stage', () => {
  const { store, at } = desk();
  T.create(store, { title: 'Mail bounce' });
  at('2026-04-01T10:00:00Z');
  ST.recordChange(store, 'T-1', 'in_progress');
  at('2026-04-01T11:00:00Z');
  ST.recordChange(store, 'T-1', 'triaged', { at: '2026-04-01T09:30:00Z' });
  assert.equal(ST.currentStage(store, 'T-1'), 'in_progress');
  assert.equal(T.get(store, 'T-1').stage, 'in_progress');
  assert.deepEqual(T.list(store, { stage: 'in_progress' }).map((t) => t.id), ['T-1']);
});

test('late entry: history is ordered by effective time and keeps the recorded time', () => {
  const { store, at } = desk();
  T.create(store, { title: 'Mail bounce' });
  at('2026-04-01T10:00:00Z');
  ST.recordChange(store, 'T-1', 'in_progress', { by: 'ana' });
  at('2026-04-01T11:00:00Z');
  ST.recordChange(store, 'T-1', 'triaged', { by: 'ana', at: '2026-04-01T05:30:00-04:00' });
  assert.deepEqual(ST.history(store, 'T-1').map((h) => [h.stage, h.at, h.recordedAt]), [
    ['new', '2026-04-01T09:00:00.000Z', '2026-04-01T09:00:00.000Z'],
    ['triaged', '2026-04-01T09:30:00.000Z', '2026-04-01T11:00:00.000Z'],
    ['in_progress', '2026-04-01T10:00:00.000Z', '2026-04-01T10:00:00.000Z'],
  ]);
});

test('late entry: recordChange returns the change as history shows it', () => {
  const { store, at } = desk();
  T.create(store, { title: 'x' });
  at('2026-04-01T12:00:00Z');
  const c = ST.recordChange(store, 'T-1', 'triaged', { by: 'ben', at: '2026-04-01T09:45:00Z' });
  assert.equal(c.stage, 'triaged');
  assert.equal(c.by, 'ben');
  assert.equal(c.at, '2026-04-01T09:45:00.000Z');
  assert.equal(c.recordedAt, '2026-04-01T12:00:00.000Z');
});

test('late entry: on a tie for the latest `at`, the change recorded last wins', () => {
  const { store, at } = desk();
  T.create(store, { title: 'x' });
  at('2026-04-01T10:00:00Z');
  ST.recordChange(store, 'T-1', 'resolved');
  at('2026-04-01T10:05:00Z');
  ST.recordChange(store, 'T-1', 'in_progress', { at: '2026-04-01T10:00:00Z' });
  at('2026-04-01T10:10:00Z');
  ST.recordChange(store, 'T-1', 'triaged', { at: '2026-04-01T09:30:00Z' });
  assert.equal(ST.currentStage(store, 'T-1'), 'in_progress');
  assert.equal(T.get(store, 'T-1').stage, 'in_progress');
  assert.deepEqual(stages(store, 'T-1'), ['new', 'triaged', 'resolved', 'in_progress']);
});

test('late entry: an `at` before the ticket was created is refused and records nothing', () => {
  const { store, at } = desk();
  T.create(store, { title: 'x' });
  at('2026-04-01T10:00:00Z');
  assert.throws(() => ST.recordChange(store, 'T-1', 'triaged', { at: '2026-04-01T08:59:59Z' }), { name: 'ValidationError', code: 'BEFORE_CREATED' });
  assert.deepEqual(stages(store, 'T-1'), ['new']);
  assert.equal(T.get(store, 'T-1').stage, 'new');
});

test('late entry: open counts and open filters follow the current stage, not the last recorded', () => {
  const { store, at } = desk();
  T.create(store, { title: 'x', assignee: 'ana' });
  at('2026-04-01T10:00:00Z');
  ST.recordChange(store, 'T-1', 'in_progress');
  at('2026-04-01T11:00:00Z');
  ST.recordChange(store, 'T-1', 'resolved', { at: '2026-04-01T09:30:00Z' });
  assert.deepEqual(R.openByAssignee(store), { ana: 1 });
  assert.deepEqual(T.list(store, { open: true }).map((t) => t.id), ['T-1']);
  assert.equal(R.totals(store).open, 1);
  assert.deepEqual(R.backlog(store), { in_progress: 1 });
  at('2026-04-01T12:00:00Z');
  ST.recordChange(store, 'T-1', 'closed');
  assert.deepEqual(R.openByAssignee(store), {});
  ST.recordChange(store, 'T-1', 'in_progress', { at: '2026-04-01T11:30:00Z' });
  assert.deepEqual(R.openByAssignee(store), {});
  assert.equal(T.get(store, 'T-1').stage, 'closed');
});

test('late entry: the daily report counts a resolve on its effective date', () => {
  const { store, at } = desk('2026-04-01T09:00:00Z');
  T.create(store, { title: 'x' });
  at('2026-04-02T08:00:00Z');
  ST.recordChange(store, 'T-1', 'resolved', { at: '2026-04-01T17:00:00Z' });
  assert.deepEqual(R.dailyReport(store), [{ date: '2026-04-01', opened: 1, resolved: 1 }]);
});

// ---------------------------------------------------------------- 2. daily report by local date
test('time zone: New York dates in winter and in summer', () => {
  const { store, at } = desk('2026-01-15T04:30:00Z'); // 23:30 EST on the 14th
  T.create(store, { title: 'winter' });
  at('2026-07-15T04:30:00Z'); // 00:30 EDT on the 15th
  T.create(store, { title: 'summer' });
  assert.deepEqual(R.dailyReport(store, { timeZone: 'America/New_York' }), [
    { date: '2026-01-14', opened: 1, resolved: 0 },
    { date: '2026-07-15', opened: 1, resolved: 0 },
  ]);
});

test('time zone: the day the clocks go forward', () => {
  const { store, at } = desk('2026-03-08T04:59:00Z'); // 23:59 EST, Mar 7
  T.create(store, { title: 'a' });
  at('2026-03-08T05:00:00Z'); // 00:00 EST, Mar 8
  T.create(store, { title: 'b' });
  at('2026-03-09T03:59:00Z'); // 23:59 EDT, Mar 8
  T.create(store, { title: 'c' });
  at('2026-03-09T04:00:00Z'); // 00:00 EDT, Mar 9
  T.create(store, { title: 'd' });
  assert.deepEqual(R.dailyReport(store, { timeZone: 'America/New_York' }), [
    { date: '2026-03-07', opened: 1, resolved: 0 },
    { date: '2026-03-08', opened: 2, resolved: 0 },
    { date: '2026-03-09', opened: 1, resolved: 0 },
  ]);
});

test('time zone: the day the clocks go back', () => {
  const { store, at } = desk('2026-11-01T04:00:00Z'); // 00:00 EDT, Nov 1
  T.create(store, { title: 'a' });
  at('2026-11-02T04:59:00Z'); // 23:59 EST, Nov 1
  T.create(store, { title: 'b' });
  at('2026-11-02T05:00:00Z'); // 00:00 EST, Nov 2
  T.create(store, { title: 'c' });
  assert.deepEqual(R.dailyReport(store, { timeZone: 'America/New_York' }), [
    { date: '2026-11-01', opened: 2, resolved: 0 },
    { date: '2026-11-02', opened: 1, resolved: 0 },
  ]);
});

test('time zone: half-hour and European zones, resolves included', () => {
  const { store, at } = desk('2026-06-01T18:45:00Z'); // 00:15 on Jun 2 in Kolkata
  T.create(store, { title: 'a', kind: 'question' });
  at('2026-06-02T18:20:00Z'); // 23:50 on Jun 2 in Kolkata
  ST.recordChange(store, 'T-1', 'answered');
  assert.deepEqual(R.dailyReport(store, { timeZone: 'Asia/Kolkata' }), [{ date: '2026-06-02', opened: 1, resolved: 1 }]);
  assert.deepEqual(R.dailyReport(store), [
    { date: '2026-06-01', opened: 1, resolved: 0 },
    { date: '2026-06-02', opened: 0, resolved: 1 },
  ]);
  const b = desk('2026-03-28T23:30:00Z'); // 00:30 CET, Mar 29
  T.create(b.store, { title: 'a' });
  b.at('2026-03-29T22:30:00Z'); // 00:30 CEST, Mar 30
  T.create(b.store, { title: 'b' });
  assert.deepEqual(R.dailyReport(b.store, { timeZone: 'Europe/Berlin' }).map((r) => r.date), ['2026-03-29', '2026-03-30']);
});

test('time zone: a backdated resolve counts on its local effective date', () => {
  const { store, at } = desk('2026-03-10T12:00:00Z');
  T.create(store, { title: 'x' });
  at('2026-03-11T15:00:00Z');
  ST.recordChange(store, 'T-1', 'resolved', { at: '2026-03-11T03:30:00Z' }); // 23:30 EDT, Mar 10
  assert.deepEqual(R.dailyReport(store, { timeZone: 'America/New_York' }), [{ date: '2026-03-10', opened: 1, resolved: 1 }]);
});

test('time zone: an unknown zone throws a RangeError', () => {
  const { store } = desk();
  T.create(store, { title: 'x' });
  assert.throws(() => R.dailyReport(store, { timeZone: 'Mars/Olympus_Mons' }), RangeError);
});

test('time zone: the command line report takes --tz', () => {
  const { store } = desk('2026-03-08T04:30:00Z');
  T.create(store, { title: 'x' });
  const r = CLI.run(['report', '--tz', 'America/New_York'], { store });
  assert.equal(r.code, 0);
  assert.deepEqual(r.lines, ['2026-03-07  opened 1  resolved 0']);
});

// ---------------------------------------------------------------- 3. new kind and stage errors
test('stage error: a stage another kind uses names every allowed stage', () => {
  let err;
  try { V.checkStage('question', 'triaged'); } catch (e) { err = e; }
  assert.ok(err instanceof V.ValidationError);
  assert.equal(err.code, 'STAGE_NOT_ALLOWED');
  assert.equal(err.kind, 'question');
  assert.equal(err.stage, 'triaged');
  assert.deepEqual(err.allowed, ['new', 'in_progress', 'answered', 'closed']);
  assert.equal(err.message, 'stage "triaged" is not allowed for kind "question" (allowed: new, in_progress, answered, closed)');
});

test('stage error: a stage no kind uses gets the same error', () => {
  for (const [kind, stage] of [['incident', 'bogus'], ['request', ''], ['question', 'Closed']]) {
    let err;
    try { V.checkStage(kind, stage); } catch (e) { err = e; }
    assert.ok(err instanceof V.ValidationError, `${kind}/${stage}`);
    assert.equal(err.code, 'STAGE_NOT_ALLOWED');
    assert.equal(err.stage, stage);
    assert.deepEqual(err.allowed, V.stagesFor(kind));
    assert.equal(err.message, `stage "${stage}" is not allowed for kind "${kind}" (allowed: ${V.stagesFor(kind).join(', ')})`);
  }
});

test('stage error: maintenance stages are refused for other kinds and vice versa', () => {
  assert.throws(() => V.checkStage('incident', 'scheduled'), {
    code: 'STAGE_NOT_ALLOWED',
    message: `stage "scheduled" is not allowed for kind "incident" (allowed: ${INCIDENT.join(', ')})`,
  });
  assert.throws(() => V.checkStage('maintenance', 'triaged'), (e) => e.code === 'STAGE_NOT_ALLOWED' && JSON.stringify(e.allowed) === JSON.stringify(MAINTENANCE));
});

test('maintenance: a new kind with its own workflow', () => {
  assert.deepEqual(V.kinds(), ['incident', 'request', 'question', 'maintenance']);
  assert.deepEqual(V.stagesFor('maintenance'), MAINTENANCE);
  assert.equal(V.doneStage('maintenance'), 'completed');
  const { store, at } = desk();
  T.create(store, { title: 'Replace the badge readers', kind: 'maintenance', assignee: 'ana' });
  ST.recordChange(store, 'T-1', 'scheduled');
  assert.deepEqual(R.openByAssignee(store), { ana: 1 });
  at('2026-04-01T15:00:00Z');
  ST.recordChange(store, 'T-1', 'completed');
  assert.deepEqual(R.openByAssignee(store), {});
  assert.deepEqual(R.dailyReport(store), [{ date: '2026-04-01', opened: 1, resolved: 1 }]);
});

test('stage error: recordChange refuses with the same error and records nothing', () => {
  const { store } = desk();
  T.create(store, { title: 'x', kind: 'request', assignee: 'ana' });
  assert.throws(() => ST.recordChange(store, 'T-1', 'nonsense'), {
    code: 'STAGE_NOT_ALLOWED',
    message: 'stage "nonsense" is not allowed for kind "request" (allowed: new, approved, in_progress, fulfilled, closed)',
  });
  assert.deepEqual(stages(store, 'T-1'), ['new']);
  assert.equal(T.get(store, 'T-1').stage, 'new');
  assert.deepEqual(R.openByAssignee(store), { ana: 1 });
});

// ---------------------------------------------------------------- 4. reopening
test('reopen: every ticket starts with reopenCount 0', () => {
  const { store } = desk();
  assert.equal(T.create(store, { title: 'x' }).reopenCount, 0);
  assert.equal(T.get(store, 'T-1').reopenCount, 0);
  assert.equal(T.list(store)[0].reopenCount, 0);
});

test('reopen: a resolved ticket goes back to in_progress and counts as open again', () => {
  const { store, at } = desk();
  T.create(store, { title: 'x', assignee: 'ana' });
  ST.recordChange(store, 'T-1', 'resolved');
  assert.deepEqual(R.openByAssignee(store), {});
  at('2026-04-01T10:00:00Z');
  const t = T.reopen(store, 'T-1', { by: 'pat' });
  assert.equal(t.stage, 'in_progress');
  assert.equal(t.reopenCount, 1);
  assert.equal(ST.currentStage(store, 'T-1'), 'in_progress');
  assert.deepEqual(ST.history(store, 'T-1').at(-1).at, '2026-04-01T10:00:00.000Z');
  assert.deepEqual(R.openByAssignee(store), { ana: 1 });
  assert.deepEqual(T.list(store, { open: true }).map((x) => x.id), ['T-1']);
});

test('reopen: each reopen notifies the assignee, even after earlier notifications were delivered', () => {
  const { store, at } = desk();
  T.create(store, { title: 'Flaky login', assignee: 'ana' });
  ST.recordChange(store, 'T-1', 'resolved');
  at('2026-04-01T10:00:00Z');
  T.reopen(store, 'T-1');
  assert.deepEqual(notes(store, 'ana').map((n) => n.type), ['assigned', 'reopened']);
  N.deliver(store, () => {});
  at('2026-04-01T11:00:00Z');
  ST.recordChange(store, 'T-1', 'closed');
  at('2026-04-01T12:00:00Z');
  T.reopen(store, 'T-1');
  const after = notes(store, 'ana');
  assert.equal(after.length, 1);
  assert.equal(after[0].type, 'reopened');
  assert.equal(after[0].ticketId, 'T-1');
  assert.equal(after[0].to, 'ana');
  assert.equal(T.get(store, 'T-1').reopenCount, 2);
});

test('reopen: an open ticket cannot be reopened and nothing changes', () => {
  const { store } = desk();
  T.create(store, { title: 'x', assignee: 'ana' });
  ST.recordChange(store, 'T-1', 'triaged');
  assert.throws(() => T.reopen(store, 'T-1'), { name: 'ValidationError', code: 'NOT_REOPENABLE' });
  assert.deepEqual(stages(store, 'T-1'), ['new', 'triaged']);
  assert.equal(T.get(store, 'T-1').reopenCount, 0);
  assert.equal(notes(store, 'ana').length, 1);
  assert.deepEqual(R.openByAssignee(store), { ana: 1 });
});

test('reopen: closed tickets of other kinds, and unassigned tickets notify nobody', () => {
  const { store } = desk();
  T.create(store, { title: 'q', kind: 'question' });
  ST.recordChange(store, 'T-1', 'closed');
  assert.equal(T.reopen(store, 'T-1').stage, 'in_progress');
  T.create(store, { title: 'm', kind: 'maintenance', assignee: 'ben' });
  ST.recordChange(store, 'T-2', 'completed');
  assert.equal(T.reopen(store, 'T-2').stage, 'in_progress');
  assert.deepEqual(N.pending(store).map((n) => [n.type, n.ticketId, n.to]), [['assigned', 'T-2', 'ben'], ['reopened', 'T-2', 'ben']]);
});

test('reopen: decided by the current stage, which a late entry does not change', () => {
  const { store, at } = desk();
  T.create(store, { title: 'x', assignee: 'ana' });
  at('2026-04-01T10:00:00Z');
  ST.recordChange(store, 'T-1', 'in_progress');
  at('2026-04-01T11:00:00Z');
  ST.recordChange(store, 'T-1', 'resolved');
  at('2026-04-01T12:00:00Z');
  ST.recordChange(store, 'T-1', 'in_progress', { at: '2026-04-01T10:30:00Z' });
  assert.deepEqual(R.openByAssignee(store), {});
  const t = T.reopen(store, 'T-1');
  assert.equal(t.stage, 'in_progress');
  assert.deepEqual(R.openByAssignee(store), { ana: 1 });
});

// ---------------------------------------------------------------- 5. assignment notifications and handover
test('assign: every change of assignee notifies the new agent', () => {
  const { store } = desk();
  T.create(store, { title: 'x' });
  T.assign(store, 'T-1', 'ana');
  T.assign(store, 'T-1', 'ben');
  T.assign(store, 'T-1', 'ana');
  assert.equal(notes(store, 'ana', 'assigned').length, 2);
  assert.equal(notes(store, 'ben', 'assigned').length, 1);
  assert.deepEqual(R.openByAssignee(store), { ana: 1 });
});

test('handover: reassignAll moves only open tickets, in creation order', () => {
  const { store } = desk();
  T.create(store, { title: 'a', assignee: 'ana' });
  T.create(store, { title: 'b', assignee: 'ben' });
  T.create(store, { title: 'c', assignee: 'ana' });
  T.create(store, { title: 'd', assignee: 'ana' });
  ST.recordChange(store, 'T-3', 'resolved');
  assert.deepEqual(T.reassignAll(store, 'ana', 'cy'), ['T-1', 'T-4']);
  assert.deepEqual(T.list(store).map((t) => t.assignee), ['cy', 'ben', 'ana', 'cy']);
});

test('handover: open counts move with the tickets and stay right afterwards', () => {
  const { store } = desk();
  T.create(store, { title: 'a', assignee: 'ana' });
  T.create(store, { title: 'b', assignee: 'ana' });
  T.create(store, { title: 'c', assignee: 'ben' });
  T.reassignAll(store, 'ana', 'ben');
  assert.deepEqual(R.openByAssignee(store), { ben: 3 });
  ST.recordChange(store, 'T-1', 'resolved');
  assert.deepEqual(R.openByAssignee(store), { ben: 2 });
  T.reopen(store, 'T-1');
  T.assign(store, 'T-2', 'ana');
  assert.deepEqual(R.openByAssignee(store), { ana: 1, ben: 2 });
});

test('handover: the new agent gets one assigned notification per moved ticket', () => {
  const { store } = desk();
  T.create(store, { title: 'a', assignee: 'ben' });
  T.assign(store, 'T-1', 'ana');
  T.create(store, { title: 'b', assignee: 'ana' });
  N.deliver(store, () => {});
  T.reassignAll(store, 'ana', 'ben', { by: 'lead' });
  assert.deepEqual(notes(store, 'ben').map((n) => [n.type, n.ticketId]), [['assigned', 'T-1'], ['assigned', 'T-2']]);
  assert.equal(notes(store, 'ana').length, 0);
});

test('handover: bad names are refused; the same agent moves nothing', () => {
  const { store } = desk();
  T.create(store, { title: 'a', assignee: 'ana' });
  assert.throws(() => T.reassignAll(store, 'ana', 'Not An Agent'), { code: 'INVALID_AGENT' });
  assert.throws(() => T.reassignAll(store, '', 'ben'), { code: 'INVALID_AGENT' });
  assert.equal(T.get(store, 'T-1').assignee, 'ana');
  assert.deepEqual(T.reassignAll(store, 'ana', 'ana'), []);
  assert.equal(notes(store, 'ana').length, 1);
  assert.deepEqual(R.openByAssignee(store), { ana: 1 });
});
