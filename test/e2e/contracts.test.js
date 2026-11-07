'use strict';
// Contract tests: the places where sir's prose (skills, agents, briefs) meets its code (CLI, hooks,
// schemas, policy) still agree. Each check here is a class of drift that has broken sir before or would
// stall a hands-off run: a skill calling a CLI command that no longer exists, a permission rule that never
// matches the command it is meant to allow, a hook whose output Claude Code would reject.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const fm = require('../../lib/frontmatter');
const policy = require('../../lib/policy');
const { ROLE_OF } = require('../../lib/models');
const { AGENTS } = require('../../bin/commands/verify');
const { HANDLERS } = require('../../hooks/bin/sir-hook');
const { initRepo, mkRepo } = require('../helpers');

const ROOT = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const walk = (dir, ext) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p, ext) : p.endsWith(ext) ? [p] : [];
});
const codeSpans = (text) => [...text.matchAll(/```[\s\S]*?```|`[^`\n]+`/g)].map((m) => m[0].replace(/^`+|`+$/g, ''));

const SKILLS = fs.readdirSync(path.join(ROOT, 'skills')).filter((s) => !s.startsWith('_'));
const skill = (s) => fm.split(read(`skills/${s}/SKILL.md`));
const toolsOf = (data) => String(data['allowed-tools'] || '').split(/,(?![^(]*\))/).map((t) => t.trim()).filter(Boolean);

function cliCommands() {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'sir.js')], { encoding: 'utf8' });
  return new Set(`${r.stdout}${r.stderr}`.split('\n').map((l) => /^ {2}([a-z-]+(?: [a-z-]+)?)\s{2,}/.exec(l)).filter(Boolean).map((m) => m[1]));
}

test('contract: every `sir <command>` in skills, agents and review briefs is a real CLI command', () => {
  const cmds = cliCommands();
  assert.ok(cmds.size > 50, `parsed ${cmds.size} commands from the CLI help`);
  const groups = new Set([...cmds].map((c) => c.split(' ')[0]));
  const files = [...walk('skills', '.md'), ...walk('agents', '.md'), ...(fs.existsSync(path.join(ROOT, 'review')) ? walk('review', '.md') : [])];
  const bad = [];
  let refs = 0;
  for (const f of files) {
    for (const span of codeSpans(read(f))) {
      for (const m of span.matchAll(/(?:^|[\s("])sir ([a-z][a-z-]*)(?: ([a-z][a-z-]*))?/gm)) {
        refs += 1;
        const [one, two] = [m[1], m[2] ? `${m[1]} ${m[2]}` : null];
        if (!(cmds.has(one) || (two && cmds.has(two)) || (groups.has(one) && !two))) bad.push(`${f}: sir ${two || one}`);
      }
    }
  }
  assert.ok(refs > 50, `found ${refs} references`);
  assert.deepEqual(bad, [], 'unknown CLI commands referenced');
});

// Commands a skill deliberately leaves to a permission prompt: a person approves them.
const ASKED_ON_PURPOSE = {
  fix: [/^git switch\b/, /^git push\b/, /^gh pr create\b/],
  init: [/^git init/],
};

// Claude Code's Bash rule matching, closely enough for these patterns: `*` matches anything.
function ruleMatches(rule, command) {
  const pat = rule.slice('Bash('.length, -1).replace(/\$\{CLAUDE_PLUGIN_ROOT\}/g, '/plugin');
  const re = new RegExp(`^${pat.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`, 's');
  return re.test(command);
}

test('contract: every command a skill tells Claude to run is covered by its allowed-tools', () => {
  const misses = [];
  for (const s of SKILLS) {
    const { data, body } = skill(s);
    const rules = toolsOf(data).filter((t) => t.startsWith('Bash('));
    for (const span of codeSpans(body)) {
      for (const line of span.split('\n')) {
        const m = /^((?:git|gh|sir) [^<>|]*?)(?:\s*<|\s*$|\s*\|)/.exec(line.trim());
        if (!m) continue;
        let cmd = m[1].trim();
        if (!cmd || cmd.includes('<sir.js>')) continue;
        if (cmd.startsWith('sir ')) cmd = `node "/plugin/bin/sir.js" ${cmd.slice(4)}`;
        if ((ASKED_ON_PURPOSE[s] || []).some((re) => re.test(cmd))) continue;
        if (!rules.some((r) => ruleMatches(r, `${cmd} x`) || ruleMatches(r, cmd))) misses.push(`${s}: ${m[1].trim()}`);
      }
    }
  }
  assert.deepEqual(misses, [], 'these commands would stop for a permission prompt (or the auto-mode classifier)');
});

test('contract: the CLI rule matches how skills actually invoke the CLI', () => {
  // skills/_shared/conventions.md defines `sir` as the quoted plugin path; a rule that misses the quote
  // never matches (this was broken in every skill until the rule was fixed).
  const conv = read('skills/_shared/conventions.md');
  assert.match(conv, /node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/sir\.js"/);
  for (const s of SKILLS) {
    const rules = toolsOf(skill(s).data).filter((t) => t.startsWith('Bash(node'));
    assert.ok(rules.some((r) => ruleMatches(r, 'node "/plugin/bin/sir.js" task list')), `${s}: no rule matches node "<root>/bin/sir.js" task list`);
    assert.ok(rules.some((r) => ruleMatches(r, 'node /plugin/bin/sir.js task list')), `${s}: no rule matches the unquoted form models also use`);
    for (const other of ['node "/elsewhere/bin/sir.js" task list', 'node /elsewhere/bin/sir.js task list']) assert.ok(!rules.some((r) => ruleMatches(r, other)), `${s}: a rule allows a sir.js outside the plugin`);
  }
});

test('contract: hooks.json, the dispatcher and the handler modules agree', () => {
  const cfg = JSON.parse(read('hooks/hooks.json')).hooks;
  const EVENT_ARG = { SessionStart: 'session-start', PreToolUse: 'pre-tool', PostToolUse: 'post-tool', PostToolUseFailure: 'post-tool-failure', Stop: 'stop', SubagentStop: 'subagent-stop', PreCompact: 'pre-compact' };
  for (const [event, entries] of Object.entries(cfg)) {
    for (const e of entries) {
      for (const h of e.hooks) {
        const m = /hooks\/bin\/sir-hook\.js" ([a-z-]+)$/.exec(h.command);
        assert.ok(m, `${event}: unexpected hook command ${h.command}`);
        assert.equal(m[1], EVENT_ARG[event], `${event} must call the dispatcher with ${EVENT_ARG[event]}`);
        assert.ok(HANDLERS[m[1]], `dispatcher has no handlers for ${m[1]}`);
        assert.ok(h.timeout <= 10, `${event}: timeout ${h.timeout}s`);
      }
    }
  }
  for (const [ev, mods] of Object.entries(HANDLERS)) {
    for (const mod of mods) assert.equal(typeof require(path.join(ROOT, 'hooks', 'bin', mod)).decide, 'function', `${ev}: ${mod} exports decide()`);
  }
});

function dispatch(arg, stdin, cwd) {
  return spawnSync(process.execPath, [path.join(ROOT, 'hooks', 'bin', 'sir-hook.js'), arg], { input: stdin, encoding: 'utf8', cwd, env: { ...process.env } });
}

test('contract: every hook event answers in a shape Claude Code accepts, whatever it is fed', () => {
  const sirRepo = initRepo();
  const plain = mkRepo({});
  const EVENTS = {
    'session-start': 'SessionStart', 'pre-tool': 'PreToolUse', 'post-tool': 'PostToolUse', 'post-tool-failure': 'PostToolUseFailure',
    stop: 'Stop', 'subagent-stop': 'SubagentStop', 'pre-compact': 'PreCompact',
  };
  const payloads = (event, cwd) => [
    '', 'not json', '{}', '[]',
    JSON.stringify({ hook_event_name: event, session_id: 'c1', cwd }),
    JSON.stringify({ hook_event_name: event, session_id: 'c1', cwd, source: 'startup', tool_name: 'Bash', tool_input: { command: 'git push --force origin main' }, tool_response: {}, agent_type: 'sir:ac-verifier', last_assistant_message: 'free text', trigger: 'auto' }),
    JSON.stringify({ hook_event_name: event, session_id: 'c1', cwd, tool_name: 'Write', tool_input: { file_path: path.join(cwd, 'src/x.js'), content: 'x' } }),
    JSON.stringify({ hook_event_name: event, session_id: 'c1', cwd, tool_name: 'mcp__x__delete_item', tool_input: {} }),
  ];
  for (const [arg, event] of Object.entries(EVENTS)) {
    for (const cwd of [sirRepo, plain]) {
      for (const p of payloads(event, cwd)) {
        const r = dispatch(arg, p, cwd);
        const what = `${arg} ← ${p.slice(0, 80) || '(empty)'}`;
        assert.equal(r.status, 0, `${what}: exit ${r.status} ${r.stderr}`);
        if (!r.stdout) continue;
        let out;
        assert.doesNotThrow(() => { out = JSON.parse(r.stdout); }, `${what}: stdout is not JSON: ${r.stdout.slice(0, 200)}`);
        assert.equal(typeof out, 'object');
        if (out.hookSpecificOutput) assert.equal(out.hookSpecificOutput.hookEventName, event, `${what}: hookEventName`);
        if (event === 'PreToolUse' && out.hookSpecificOutput && 'permissionDecision' in out.hookSpecificOutput) {
          assert.ok(['deny', 'ask'].includes(out.hookSpecificOutput.permissionDecision), `${what}: the gate may only deny or ask`);
          assert.equal(typeof out.hookSpecificOutput.permissionDecisionReason, 'string');
        }
        if ('decision' in out) {
          assert.ok(['Stop', 'SubagentStop'].includes(event), `${what}: only Stop/SubagentStop may block`);
          assert.equal(out.decision, 'block');
          assert.equal(typeof out.reason, 'string');
        }
      }
    }
  }
});

test('contract: agents, return schemas, model routing and policy roles name the same agents', () => {
  const files = fs.readdirSync(path.join(ROOT, 'agents')).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort();
  const schemas = Object.keys(require('../../schemas/returns.schema.json').$defs).sort();
  assert.deepEqual([...AGENTS].sort(), files, 'bin/commands/verify.js AGENTS vs agents/');
  assert.deepEqual(schemas, files, 'schemas/returns.schema.json definitions vs agents/');
  assert.deepEqual(Object.keys(ROLE_OF).sort(), files, 'lib/models.js ROLE_OF vs agents/');
  for (const a of [...policy.READONLY_AGENTS, ...Object.keys(policy.CONFINED_AGENTS)]) {
    assert.ok(files.includes(a.replace(/^sir:/, '')), `policy names unknown agent ${a}`);
  }
  for (const a of policy.READONLY_AGENTS) {
    const { data } = fm.split(read(`agents/${a.replace(/^sir:/, '')}.md`));
    const tools = String(data.tools).split(',').map((t) => t.trim());
    assert.ok(!tools.some((t) => ['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(t)), `${a} is read-only in policy but its tools allow writing`);
  }
  // Every sir:<agent> a skill or shared reference spawns exists.
  for (const f of [...walk('skills', '.md'), ...walk('agents', '.md')]) {
    for (const m of read(f).matchAll(/`sir:([a-z-]+)`/g)) {
      if (SKILLS.includes(m[1])) continue; // a skill reference like `sir:do`
      assert.ok(files.includes(m[1]), `${f} refers to unknown agent sir:${m[1]}`);
    }
  }
});

test('contract: skills pass JSON through files, never heredocs or stdin (worktree sessions refuse them)', () => {
  // Inside an EnterWorktree session Claude Code refuses multi-line commands it cannot check ("too complex to
  // verify that it stays inside the worktree"), which stalled verification in a live hands-off run. Only the
  // read-only review agents keep stdin: they cannot write files and do not run in a worktree session.
  const STDIN_OK = new Set(['skills/review/SKILL.md', 'agents/review-specialist.md', 'agents/review-validator.md']);
  const bad = [];
  for (const f of [...walk('skills', '.md'), ...walk('agents', '.md')]) {
    if (STDIN_OK.has(f)) continue;
    for (const span of codeSpans(read(f))) if (/--json -(\s|$)|<<-?\s*'?[A-Z_]+'?/.test(span)) bad.push(`${f}: ${span.split('\n')[0].slice(0, 80)}`);
  }
  assert.deepEqual(bad, []);
});

test('contract: every CLI command that takes --json reads it from a file', () => {
  const { cli, initRepo: init } = require('../helpers');
  const dir = init();
  const f = path.join(dir, '.sir', 'runs', 'input', 'task.json');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ title: 'From a file', goal: 'Prove --json reads a file path.', acceptance_criteria: ['the task exists'] }));
  const r = cli(dir, ['task', 'add', '--json', f]);
  assert.equal(r.code, 0, r.stdout);
  const ret = path.join(dir, '.sir', 'runs', 'input', 'ret.json');
  fs.writeFileSync(ret, '{"ac_index":1,"verdict":"PASS","evidence":"t","file":null,"line":null,"confidence":"high"}');
  assert.equal(cli(dir, ['return', 'check', 'ac-verifier', '--json', ret]).code, 0, 'return check reads a file');
});

test('contract: a --json path that does not exist is reported as a missing file, not as bad JSON', () => {
  // Seen live: a write refused in a worktree session left the path missing, and the CLI said
  // "not valid JSON: Unexpected token '/'", which sent the model looking in the wrong place.
  const { cli, initRepo: init } = require('../helpers');
  const dir = init();
  for (const p of ['.sir/runs/input/missing.json', '/tmp/definitely-missing-sir-input.json']) {
    const r = cli(dir, ['task', 'add', '--json', p]);
    assert.notEqual(r.code, 0);
    assert.match(`${r.stdout}${r.stderr}`, /no such file/i, p);
  }
});

test('contract: in a worktree session, JSON input files go inside the current worktree (conventions and CLI hint agree)', () => {
  // Seen in a dry run: the model kept writing .sir/runs/input/*.json to the main checkout's path from a
  // worktree session, and Claude Code refused every write.
  const conv = read('skills/_shared/conventions.md');
  const line = conv.split('\n').find((l) => l.includes('.sir/runs/input/'));
  assert.match(line, /inside the current worktree/, 'the input-file rule says where to write in a worktree session');
  assert.match(line, /never (to )?the main checkout/i, 'and names the path that is refused');
  const { cli, initRepo: init } = require('../helpers');
  const r = cli(init(), ['task', 'add', '--json', '.sir/runs/input/missing.json']);
  assert.match(r.json.error, /inside the current worktree/, 'the missing-file hint uses the same words');
  assert.match(r.json.error, /not the main checkout/);
});

test('contract: follow-ups are filed with a draft contract (goal + an AC), never as a bare --title entry', () => {
  // Seen in a dry run: a follow-up filed from /sir:do with `task add --title` had no contract, so
  // `/sir:do next` never picked it up.
  const bad = [];
  for (const f of [...walk('skills', '.md'), ...walk('agents', '.md')]) {
    for (const line of read(f).split('\n')) {
      if (!/follow-?ups?\b/i.test(line) || !/task add/.test(line)) continue;
      if (/task add --title/.test(line) || !/task add --json/.test(line)) bad.push(`${f}: ${line.trim().slice(0, 100)}`);
    }
  }
  assert.deepEqual(bad, [], 'follow-up lines must use `sir task add --json <file>`');
  const guard = skill('do').body.split('\n').find((l) => /follow-ups?/i.test(l) && l.startsWith('- **Never edit outside'));
  assert.ok(guard, '/sir:do Guardrails say how to file follow-ups');
  assert.match(guard, /`sir task add --json \.sir\/runs\/input\/[^`]+\.json`/);
  assert.match(guard, /goal/);
  assert.match(guard, /acceptance criterion/);
});

test('contract: /sir:do cuts the task worktree from an explicit base, the sha it checkpoints', () => {
  // Seen in a dry run: EnterWorktree with `name` branches from origin/<default>, not from the local HEAD the
  // task builds on, so a task got a stale base and the session rebuilt the worktree by hand.
  const body = skill('do').body;
  const step4 = body.slice(body.indexOf('## Step 4'), body.indexOf('## Step 5'));
  assert.match(step4, /`git rev-parse HEAD`[^\n]*`<base>`/, 'records the main checkout HEAD as <base> first');
  assert.match(step4, /`git worktree add \.claude\/worktrees\/<id> -b worktree-<id> <base>`/, 'creates the worktree on <base> explicitly');
  assert.match(step4, /\*\*EnterWorktree\*\* tool with `path`/, 'enters the existing worktree by path');
  assert.doesNotMatch(step4, /EnterWorktree\*\* tool with name/, 'never lets EnterWorktree pick the base');
  assert.match(step4, /"base_commit": "<base>"/, 'the base_commit checkpoint is the recorded sha');
  assert.match(step4, /unavailable/, 'keeps the fallback for sessions without EnterWorktree');
});
