'use strict';
// Two stops 5.17.0 caused in a real /sir:yolo run. (1) The gate sent every `npx playwright install` to sir tools, but
// the project's own criterion required that command to exit 0 inside the sandbox; with the browsers already installed
// it is a no-op that succeeds there, so no agent could verify the criterion and it came back UNCLEAR. (2) Going on with
// an independent feature after the scaffold stopped, `sir build start` could not leave build/scaffold: the stopped
// build's planning files were uncommitted there and the switch would have overwritten them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, hook, tmpdir } = require('./helpers');
const policy = require('../lib/policy');

const put = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof o === 'string' ? o : JSON.stringify(o)); };

// ---------------------------------------------------------------- (1) the redirect only when a download would happen

const BROWSERS = { browsers: [
  { name: 'chromium', revision: '1255', installByDefault: true }, { name: 'chromium-headless-shell', revision: '1255', installByDefault: true },
  { name: 'firefox', revision: '1572', installByDefault: true }, { name: 'webkit', revision: '2388', installByDefault: true },
  { name: 'ffmpeg', revision: '1013', installByDefault: true }, { name: 'android', revision: '1001', installByDefault: false },
] };

function project(installed) {
  const dir = initRepo();
  put(path.join(dir, '.claude', 'settings.json'), { sandbox: { enabled: true } });
  put(path.join(dir, 'node_modules/playwright-core/browsers.json'), BROWSERS);
  const cache = tmpdir('sir-pw-cache-');
  for (const d of installed) put(path.join(cache, d, 'INSTALLATION_COMPLETE'), '');
  return { dir, cache };
}
function decide(p, command) {
  const prev = process.env.PLAYWRIGHT_BROWSERS_PATH;
  process.env.PLAYWRIGHT_BROWSERS_PATH = p.cache;
  try { return policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: p.dir, sessionId: 's1' }); } finally {
    if (prev === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH; else process.env.PLAYWRIGHT_BROWSERS_PATH = prev;
  }
}

test('a browser install whose browsers are already in the cache runs in the sandbox: it downloads nothing', () => {
  const p = project(['chromium-1255', 'chromium_headless_shell-1255', 'ffmpeg-1013']);
  assert.notEqual(decide(p, 'npx playwright install chromium').rule, 'sandbox-download', 'a criterion may name this command');
  assert.equal(decide(p, 'npx playwright install firefox').rule, 'sandbox-download', 'firefox is not installed');
  assert.equal(decide(p, 'npx playwright install').rule, 'sandbox-download', 'the default set includes firefox and webkit');
  const all = project(['chromium-1255', 'chromium_headless_shell-1255', 'firefox-1572', 'webkit-2388', 'ffmpeg-1013']);
  assert.notEqual(decide(all, 'npx playwright install').rule, 'sandbox-download');
  const half = project(['chromium-1255']);
  assert.equal(decide(half, 'npx playwright install chromium').rule, 'sandbox-download', 'chromium also needs its headless shell and ffmpeg');
  const none = project([]);
  assert.match(decide(none, 'npx playwright install chromium').reason, /tools playwright-install chromium/);
});

test('a criterion UNCLEAR because sir\'s own gate refused its command is not a stop for yolo', () => {
  const doSkill = fs.readFileSync(path.join(__dirname, '..', 'skills/do/SKILL.md'), 'utf8');
  assert.match(doSkill, /\[sandbox-download\][^\n]*sir tools playwright-install[^\n]*then run the command again/);
});

// ---------------------------------------------------------------- (2) leaving a stopped build's branch

const SESSION = 'yolo-fx1';
const INIT = 'site';
const ROADMAP = '# Roadmap\n\n| Phase | Goal | Features | Exit criteria | Depends on |\n|---|---|---|---|---|\n| 1 | Skeleton | scaffold | runs | |\n| 2 | Spec | spec-update | written | |\n';
const GH = path.join(__dirname, 'fixtures', 'gh-merge-stub');
const typed = (args) => ({ type: 'user', isSidechain: false, origin: { kind: 'human' }, message: { role: 'user', content: `<command-message>sir:yolo</command-message>\n<command-name>/sir:yolo</command-name>\n<command-args>${args}</command-args>` } });

test('going on after a stopped build saves its uncommitted planning files on its own branch first', () => {
  const dir = initRepo({ 'README.md': '# site\n' });
  put(path.join(dir, 'work/initiatives', INIT, 'roadmap.md'), ROADMAP);
  for (const b of ['scaffold', 'spec-update']) put(path.join(dir, 'work/briefs', `${b}.md`), `# Brief: ${b}\n`);
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'initiative');
  const origin = path.join(tmpdir(), 'origin.git');
  git(path.dirname(origin), 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'remote', 'add', 'origin', origin);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  const tx = path.join(tmpdir('sir-yolo-tx-'), 'session.jsonl');
  fs.writeFileSync(tx, JSON.stringify(typed(INIT)) + '\n');
  hook('sir-hook.js', { hook_event_name: 'SessionStart', session_id: SESSION, cwd: dir, source: 'startup', transcript_path: tx });
  const env = { PATH: `${GH}:${process.env.PATH}`, GH_STUB_DIR: tmpdir('sir-gh-stub-'), GH_STUB_ORIGIN: origin };
  assert.equal(cli(dir, ['yolo', 'start', INIT, '--session', SESSION], undefined, env).code, 0);
  assert.equal(cli(dir, ['build', 'start', 'scaffold', '--brief', 'work/briefs/scaffold.md', '--session', SESSION], undefined, env).code, 0);
  // The scaffold's plan: one file committed and edited since, the rest new. todo.md is tracked on main too.
  put(path.join(dir, 'work/specs/scaffold/spec.md'), '# Spec v1\n');
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'scaffold spec');
  put(path.join(dir, 'work/specs/scaffold/spec.md'), '# Spec v2\n');
  put(path.join(dir, 'work/specs/scaffold/tasks.json'), { tasks: [] });
  fs.appendFileSync(path.join(dir, 'work/todo.md'), '\n- [ ] `DEMO-001` — skeleton\n');
  assert.equal(cli(dir, ['build', 'stop', 'scaffold', '--reason', 'AC2 UNCLEAR', '--stage', 'do'], undefined, env).code, 0);

  const st = cli(dir, ['yolo', 'status', INIT], undefined, env).json;
  assert.equal(st.slug, 'spec-update', JSON.stringify(st));
  const r = cli(dir, ['build', 'start', 'spec-update', '--brief', 'work/briefs/spec-update.md', '--session', SESSION], undefined, env);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'build/spec-update');
  assert.ok(!fs.existsSync(path.join(dir, 'work/specs/scaffold')), 'the new feature starts at main, without the scaffold\'s plan');
  assert.equal(git(dir, 'show', 'build/scaffold:work/specs/scaffold/spec.md'), '# Spec v2');
  assert.match(git(dir, 'show', 'build/scaffold:work/todo.md'), /DEMO-001/);
  assert.ok(git(dir, 'show', 'build/scaffold:work/specs/scaffold/tasks.json'));
  assert.ok(r.json.steps.some((s) => /saved build\/scaffold's uncommitted state/.test(s)), JSON.stringify(r.json.steps));
});
