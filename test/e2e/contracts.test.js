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

// The git/gh/sir commands in `body`'s code spans that none of `rules` allows (`skip` = patterns left out).
function uncovered(label, rules, body, skip = []) {
  const misses = [];
  for (const span of codeSpans(body)) {
    for (const line of span.split('\n')) {
      const m = /^((?:git|gh|sir) [^<>|]*?)(?:\s*<|\s*$|\s*\|)/.exec(line.trim());
      if (!m) continue;
      let cmd = m[1].trim();
      if (!cmd || cmd.includes('<sir.js>')) continue;
      if (cmd.startsWith('sir ')) cmd = `node "/plugin/bin/sir.js" ${cmd.slice(4)}`;
      if (skip.some((re) => re.test(cmd))) continue;
      if (!rules.some((r) => ruleMatches(r, `${cmd} x`) || ruleMatches(r, cmd))) misses.push(`${label}: ${m[1].trim()}`);
    }
  }
  return misses;
}

test('contract: every command a skill tells Claude to run is covered by its allowed-tools', () => {
  const misses = [];
  for (const s of SKILLS) {
    const { data, body } = skill(s);
    misses.push(...uncovered(s, toolsOf(data).filter((t) => t.startsWith('Bash(')), body, ASKED_ON_PURPOSE[s]));
  }
  assert.deepEqual(misses, [], 'these commands would stop for a permission prompt (or the auto-mode classifier)');
});

// /sir:build runs plan, do, review, fix and ship in its own turn (it reads each SKILL.md and follows it with
// that skill's `## Build mode` section), so its allowed-tools are the ones that apply to every command they run.
const BUILD_STAGES = ['plan', 'do', 'review', 'fix', 'ship'];
// Commands of a stage skill that its build mode never runs: /sir:fix runs with --here, which skips the fix
// branches (`git switch`) and the per-finding PRs (`gh pr create`).
const BUILD_SKIPS = { fix: [/^git switch\b/, /^gh pr create\b/] };
const sectionOf = (body, heading) => {
  const i = body.indexOf(`\n${heading}\n`);
  if (i < 0) return null;
  const rest = body.slice(i + heading.length + 2);
  const j = rest.search(/^## /m);
  return j < 0 ? rest : rest.slice(0, j);
};

test('contract: skills/build/SKILL.md names every next value that lib/build.js can return, once each', () => {
  const { NEXT } = require('../../lib/build');
  const loop = sectionOf(skill('build').body, '## Step 2 — The loop');
  assert.ok(loop, 'skills/build/SKILL.md has a "## Step 2 — The loop" section');
  const named = [...loop.matchAll(/^- `([a-z]+)`/gm)].map((m) => m[1]);
  assert.deepEqual([...named].sort(), [...NEXT].sort(), 'one bullet per `next` value, and no others');
  // Each stage that is a skill is run through that skill's build mode.
  for (const s of BUILD_STAGES) {
    const line = loop.split('\n').find((l) => l.startsWith(`- \`${s}\``));
    assert.match(line, new RegExp(`\\[/sir:${s}\\]\\(\\.\\./${s}/SKILL\\.md#build-mode\\)`), `next=${s} follows /sir:${s}'s build mode`);
  }
  assert.match(loop.split('\n').find((l) => l.startsWith('- `ready`')), /\[\/sir:ship\]\(\.\.\/ship\/SKILL\.md#build-mode\)/, 'next=ready runs the ship ready/repair loop');
});

test('contract: the skills with a ## Build mode section are exactly the stages /sir:build names', () => {
  const withMode = SKILLS.filter((s) => sectionOf(skill(s).body, '## Build mode') !== null).sort();
  assert.deepEqual(withMode, [...BUILD_STAGES].sort());
  const body = skill('build').body;
  for (const s of withMode) assert.ok(body.includes(`](../${s}/SKILL.md#build-mode)`), `skills/build/SKILL.md links /sir:${s}'s build mode`);
  assert.ok(body.includes('${CLAUDE_PLUGIN_ROOT}/skills/<stage>/SKILL.md'), 'and says where to read each stage skill');
});

test("contract: /sir:build's allowed-tools cover every command its stages run in build mode", () => {
  const { data, body } = skill('build');
  const rules = toolsOf(data).filter((t) => t.startsWith('Bash('));
  const misses = uncovered('build', rules, body);
  for (const s of BUILD_STAGES) misses.push(...uncovered(`build → ${s}`, rules, skill(s).body, BUILD_SKIPS[s]));
  assert.deepEqual(misses, [], 'these commands would stop a build for a permission prompt (or the auto-mode classifier)');
  assert.equal(data['disable-model-invocation'], true, '/sir:build pushes, so only a person starts it');
  assert.ok(data['argument-hint'], 'it has an argument hint');
});

test('contract: every sir build command and sir task commit is named by a skill (and the CLI-reference contract checks them)', () => {
  const cmds = [...cliCommands()].filter((c) => c.startsWith('build '));
  assert.deepEqual(cmds.sort(), ['build assume', 'build batch-check', 'build budget', 'build integrate', 'build mark', 'build parallel-reset', 'build parallel-stats', 'build resume', 'build reverify', 'build start', 'build status', 'build stop', 'build sync']);
  const text = [...walk('skills', '.md')].map((f) => codeSpans(read(f)).join('\n')).join('\n');
  for (const c of [...cmds, 'task commit']) assert.match(text, new RegExp(`(^|[\\s("])sir ${c}\\b`, 'm'), `no skill runs sir ${c}`);
  assert.ok(cliCommands().has('task commit'));
});

test('contract: each build mode makes the overrides the spec names', () => {
  const mode = (s) => sectionOf(skill(s).body, '## Build mode') || '';
  const want = {
    plan: [/one numbered list/, /once/, /`sir build assume <slug> --json [^`]+`/, /`sir plan approve <slug> spec`/, /`sir plan approve <slug> plan`/, /`sir plan import <slug>`/],
    do: [/`sir build assume <slug> --json [^`]+`/, /`sir build stop <slug> --reason "[^"]+"[^`]*`/, /`sir task commit <ID> --cwd <worktree>`/, /\*\*ExitWorktree\*\* with `keep`/, /`sir build integrate <slug> <ID>`/, /on_pre_existing/, /exhaustion report/, /[Dd]o not wait/],
    review: [/`\/sir:review code --yes`/, /only_untracked/, /`sir build stop <slug>/],
    fix: [/--here --min <fix_min>/, /`sir config get build\.fix_min`/, /without asking/, /`sir task add --json [^`]+`/, /draft contract/, /`sir build mark <slug> fixed --json [^`]+`/, /`sir build stop <slug>/],
    ship: [/`build\.version`/, /`--no-bump`/, /`suggested_message`/, /`git push -u origin <B>`/, /`sir ship pr /, /`sir build mark <slug> shipped --json [^`]+`/, /`sir build stop <slug>/],
  };
  const missing = [];
  for (const [s, res] of Object.entries(want)) for (const re of res) if (!re.test(mode(s))) missing.push(`${s}: ${re}`);
  assert.deepEqual(missing, []);
  // Only plan asks: the build's one question round. No other build mode asks the user anything.
  for (const s of BUILD_STAGES.filter((x) => x !== 'plan')) assert.match(mode(s), /[Nn]ever ask/, `${s}'s build mode never asks`);
});

test('contract: /sir:build lists the stop conditions, each with how it stops the build', () => {
  const stops = sectionOf(skill('build').body, '## Stop conditions');
  assert.ok(stops, 'skills/build/SKILL.md has a "## Stop conditions" section');
  assert.match(stops, /`sir build stop <slug> --reason "<text>" --stage <stage>`/, 'says the command a stage stops the build with');
  const bullets = stops.split('\n').filter((l) => l.startsWith('- '));
  for (const re of [/no recommendation/, /repair cap/, /contract/, /pre_existing/, /proof/, /budget/, /policy deny/]) {
    const b = bullets.find((l) => re.test(l));
    assert.ok(b, `a stop condition matching ${re}`);
    // The budget is the one stop status reports itself; every other names the stage that runs sir build stop.
    assert.match(b, re.source === 'budget' ? /`sir build status` reports `stopped`/ : /`--stage [a-z<]/, `${re}: says how the build stops`);
  }
  const body = skill('build').body;
  assert.match(body, /`sir build resume <slug>`/, 'a stopped build is resumed with sir build resume');
  assert.match(body, /`sir build start <slug> --brief <path> --session \$\{CLAUDE_SESSION_ID\}`/);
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
  fs.writeFileSync(ret, '{"task_id":"DEMO-001","ac_index":1,"verdict":"PASS","evidence":"t","file":null,"line":null,"confidence":"high"}');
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
