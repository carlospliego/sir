'use strict';
// Claude Code 2.1.319 subagents return through a SubagentHandback tool call, and SubagentStop then carries an
// empty last_assistant_message. The return validator read that as "did not parse" and blocked, so agent-end
// recorded no end and logged no verdict, and `sir verify record` refused every verdict for want of a logged
// return: both live hands-off cases stopped at do. The return is now read from the handback (in the agent's
// transcript at SubagentStop), and checked when the agent hands it back, where a denial lets it fix the return.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { initRepo, hook } = require('./helpers');

const block = (o) => '```json\n' + JSON.stringify(o) + '\n```';
const pass = { task_id: 'DEMO-001', ac_index: 1, verdict: 'PASS', evidence: 'returns 2', confidence: 'high' };
const fail = { ...pass, verdict: 'FAIL', evidence: 'returns 8' };

// A subagent transcript whose last act is handing `message` back.
function transcript(message) {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sir-handback-')), 'agent.jsonl');
  const lines = [
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Checking.' }, { type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'npm test' } }] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'ok' }] } },
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 't2', name: 'SubagentHandback', input: { message } }] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't2', content: [{ type: 'text', text: '{"success":true}' }] }] } },
  ];
  fs.writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  return f;
}
const stop = (dir, extra) => ({ cwd: dir, session_id: 's', hook_event_name: 'SubagentStop', agent_type: 'sir:ac-verifier', agent_id: 'ag1', last_assistant_message: '', ...extra });
const handback = (dir, message, agentId = 'ag1', type = 'sir:ac-verifier') => ({
  cwd: dir, session_id: 's', hook_event_name: 'PreToolUse', agent_type: type, agent_id: agentId, tool_name: 'SubagentHandback', tool_input: { message },
});

test('SubagentStop after a handback: the validator reads the handed-back return and lets a valid one end', () => {
  const dir = initRepo({});
  const r = hook('sir-hook.js', stop(dir, { agent_transcript_path: transcript(block(pass)) }));
  assert.equal(r.code, 0);
  assert.equal(r.json, null, `no block: ${r.stdout}`);
});

test('SubagentStop after a handback: agent-end logs the verdict and the end', () => {
  const dir = initRepo({});
  hook('sir-hook.js', stop(dir, { agent_transcript_path: transcript(`Done.\n${block(fail)}`) }));
  const rows = fs.readFileSync(path.join(dir, '.sir', 'runs', 'verdicts.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(rows.map((x) => [x.agent, x.task_id, x.ac_index, x.outcome]), [['ac-verifier', 'DEMO-001', 1, 'FAIL']]);
  const ends = fs.readdirSync(path.join(dir, '.sir', 'runs', 'agents')).flatMap((f) => fs.readFileSync(path.join(dir, '.sir', 'runs', 'agents', f), 'utf8').trim().split('\n')).map((l) => JSON.parse(l)).filter((e) => e.ev === 'end');
  assert.equal(ends.length, 1);
});

// pr-check, 2026-11-09: SubagentStop can fire before Claude Code has written the handback to the agent's
// transcript, and after the session enters a worktree the transcript path it gives can point where nothing is.
// The stop then saw no return: it blocked a surveyor that had already handed back, and logged no end and no
// verdict for most verifiers and refuters. A valid handback is now recorded as it completes (PostToolUse).
const handedBack = (dir, message, agentId = 'ag1', type = 'sir:ac-verifier') => ({ ...handback(dir, message, agentId, type), hook_event_name: 'PostToolUse', tool_response: { success: true } });
const runsOf = (dir) => path.join(dir, '.sir', 'runs');
const verdictRows = (dir) => { try { return fs.readFileSync(path.join(runsOf(dir), 'verdicts.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const endRows = (dir) => { try { return fs.readdirSync(path.join(runsOf(dir), 'agents')).flatMap((f) => fs.readFileSync(path.join(runsOf(dir), 'agents', f), 'utf8').trim().split('\n')).filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.ev === 'end'); } catch { return []; } };

test('a valid handback is logged when it completes, so a stop that cannot read the transcript loses nothing', () => {
  const dir = initRepo({});
  hook('sir-hook.js', handedBack(dir, block(fail)));
  assert.deepEqual(verdictRows(dir).map((x) => [x.agent, x.agent_id, x.ac_index, x.outcome]), [['ac-verifier', 'ag1', 1, 'FAIL']]);
  assert.equal(endRows(dir).length, 1, 'the end is on record');
  // The stop then finds no transcript: no block, and nothing logged twice.
  const r = hook('sir-hook.js', stop(dir, { agent_transcript_path: path.join(os.tmpdir(), 'sir-missing', 'agent.jsonl') }));
  assert.equal(r.json, null, `no block: ${r.stdout}`);
  assert.equal(verdictRows(dir).length, 1);
  // A stop that can read it does not log it again either.
  hook('sir-hook.js', stop(dir, { agent_transcript_path: transcript(block(fail)) }));
  assert.equal(verdictRows(dir).length, 1);
});

test('a surveyor that handed back is not blocked at a stop whose transcript is missing', () => {
  const dir = initRepo({});
  const ret = block({ files: [], conventions: [], overlapping_tasks: [], questions: [] });
  hook('sir-hook.js', handedBack(dir, ret, 'sv1', 'sir:surveyor'));
  const r = hook('sir-hook.js', stop(dir, { agent_type: 'sir:surveyor', agent_id: 'sv1', agent_transcript_path: '/nonexistent/agent.jsonl' }));
  assert.equal(r.json, null, `no block: ${r.stdout}`);
});

test('an invalid handback that went through after its one denial is not logged as a verdict', () => {
  const dir = initRepo({});
  hook('sir-hook.js', handedBack(dir, 'not json'));
  assert.equal(verdictRows(dir).length, 0);
});

test('SubagentStop with neither a message nor a handback still blocks as malformed', () => {
  const dir = initRepo({});
  const r = hook('sir-hook.js', stop(dir, {}));
  assert.equal(r.json && r.json.decision, 'block');
});

test('SubagentHandback: a sir agent handing back two JSON blocks is denied once, naming the rule', () => {
  const dir = initRepo({});
  const two = `${block(fail)}\nOn reflection:\n${block(pass)}`;
  const first = hook('sir-hook.js', handback(dir, two));
  const out = first.json && first.json.hookSpecificOutput;
  assert.equal(out && out.permissionDecision, 'deny', first.stdout);
  assert.match(out.permissionDecisionReason, /exactly one/);
  // Bounded like the stop-time retry: the second handback goes through and the orchestrator treats it as malformed.
  const second = hook('sir-hook.js', handback(dir, two));
  assert.notEqual(second.json && second.json.hookSpecificOutput && second.json.hookSpecificOutput.permissionDecision, 'deny');
});

test('SubagentHandback: a return that does not parse or match the schema is denied; a valid one and non-sir agents pass', () => {
  const dir = initRepo({});
  const deny = (r) => r.json && r.json.hookSpecificOutput && r.json.hookSpecificOutput.permissionDecision === 'deny';
  assert.ok(deny(hook('sir-hook.js', handback(dir, 'All three ACs pass.', 'ag2'))));
  assert.ok(deny(hook('sir-hook.js', handback(dir, block({ verdict: 'PASS' }), 'ag3'))));
  assert.ok(!deny(hook('sir-hook.js', handback(dir, block(pass), 'ag4'))));
  assert.ok(!deny(hook('sir-hook.js', handback(dir, 'free text', 'ag5', 'general-purpose'))));
});

// A review specialist records its findings with `sir review add` (which validates them) and hands back only that
// command's acknowledgement, as agents/review-specialist.md tells it to. The schema described the findings, so
// every specialist's handback was denied (hands-off-build, 4 denials).
test('review specialist: the record command\'s acknowledgement is its return; a failed one is not', () => {
  const dir = initRepo({});
  const ack = { ok: true, specialist: 'correctness', pass: 1, added: [], new_root_issues: 0, total: 0, loop_done: true };
  const deny = (r) => r.json && r.json.hookSpecificOutput && r.json.hookSpecificOutput.permissionDecision === 'deny';
  assert.ok(!deny(hook('sir-hook.js', handback(dir, JSON.stringify(ack, null, 2), 'rs1', 'sir:review-specialist'))));
  assert.ok(!deny(hook('sir-hook.js', handback(dir, block(ack), 'rs2', 'sir:review-specialist'))));
  assert.equal(hook('sir-hook.js', { ...stop(dir, { agent_type: 'sir:review-specialist', last_assistant_message: block(ack) }) }).json, null);
  assert.ok(deny(hook('sir-hook.js', handback(dir, block({ ok: false, errors: ['findings[0].file: required'] }), 'rs3', 'sir:review-specialist'))));
  assert.ok(deny(hook('sir-hook.js', handback(dir, block({ ok: true }), 'rs4', 'sir:review-specialist'))), 'an ack names its specialist');
});

// pr-check of 5.7.0 (2026-11-09): a review validator records its vote with `sir review validate` (which checks it
// against the same schema) and hands back that command's output, as agents/review-validator.md and /sir:review tell
// it to. Only the specialist's acknowledgement was accepted, so two validators were denied in hands-off-build.
test('review validator: the record command\'s acknowledgement is its return; a failed or empty one is not', () => {
  const dir = initRepo({});
  const deny = (r) => r.json && r.json.hookSpecificOutput && r.json.hookSpecificOutput.permissionDecision === 'deny';
  const as = (v, id) => hook('sir-hook.js', handback(dir, typeof v === 'string' ? v : JSON.stringify(v, null, 2), id, 'sir:review-validator'));
  assert.ok(!deny(as({ ok: true, recorded: 1 }, 'rv1')));
  assert.ok(!deny(as(block({ ok: true, recorded: 1 }), 'rv2')));
  assert.ok(!deny(as({ finding_id: 'F-x-1', upheld: true, proof: 'src/a.js:1 says so' }, 'rv3')), 'the vote itself is still a return');
  assert.ok(deny(as({ ok: false, errors: ['F-x-1: $: missing required property "proof"'] }, 'rv4')));
  assert.ok(deny(as({ ok: true, recorded: 0 }, 'rv5')), 'nothing recorded');
  assert.ok(deny(as({ ok: true }, 'rv6')));
  assert.ok(deny(as({ ok: true, recorded: 1, upheld: false }, 'rv7')), 'only the acknowledgement, nothing else');
});
