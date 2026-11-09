'use strict';
// GAPS.md G28: the code graph. Definitions, references, imports and tests for JS and Python; a cache that
// re-parses only changed files; queries that never write (read-only agents run them); an off switch.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, cli } = require('./helpers');

const ROOT = path.join(__dirname, '..');
const FILES = {
  'src/a.js': "'use strict';\nfunction parse(s) { return s.trim(); }\nclass Box {\n  open(x) {\n    if (x) { return 1; }\n  }\n}\nmodule.exports = { parse, Box };\n",
  'src/b.js': "const { parse } = require('./a');\nexports.run = (s) => parse(s);\n",
  'test/a.test.js': "const { parse } = require('../src/a');\nparse(' x ');\n",
  'pkg/__init__.py': '',
  'pkg/core.py': 'class Engine:\n    def run(self):\n        return 1\n\ndef start():\n    return Engine()\n',
  'app.py': 'from pkg.core import Engine\n\nEngine().run()\n',
  'tests/test_core.py': 'from pkg import core\n\ndef test_start():\n    assert core.start()\n',
};
function setup(files = FILES) {
  const dir = initRepo(files);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'init');
  return dir;
}
const cache = (dir) => path.join(dir, '.sir', 'runs', 'graph', 'main.json');

test('graph find: where a symbol is defined, and which files and tests reference it', () => {
  const dir = setup();
  const r = cli(dir, ['graph', 'find', 'parse']).json;
  assert.equal(r.match, 'exact');
  assert.deepEqual(r.definitions, [{ name: 'parse', kind: 'function', file: 'src/a.js', line: 2 }]);
  assert.deepEqual(r.references.parse.files, ['src/b.js', 'test/a.test.js']);
  assert.deepEqual(r.references.parse.tests, ['test/a.test.js']);
  const m = cli(dir, ['graph', 'find', 'open']).json.definitions;
  assert.deepEqual(m, [{ name: 'open', kind: 'method', parent: 'Box', file: 'src/a.js', line: 4 }]);
  assert.equal(cli(dir, ['graph', 'find', 'engin']).json.match, 'partial', 'case-insensitive substring when nothing matches exactly');
});

test('graph file: a JS file\'s importers and tests', () => {
  const dir = setup();
  const r = cli(dir, ['graph', 'file', 'src/a.js']).json;
  assert.deepEqual(r.symbols.map((s) => s.name), ['parse', 'Box', 'open']);
  assert.deepEqual(r.imported_by, ['src/b.js', 'test/a.test.js']);
  assert.deepEqual(r.tests, ['test/a.test.js']);
  assert.deepEqual(cli(dir, ['graph', 'file', 'src/b.js']).json.imports.files, ['src/a.js']);
});

test('graph file: Python modules resolve, including `from pkg import module`', () => {
  const dir = setup();
  const r = cli(dir, ['graph', 'file', 'pkg/core.py']).json;
  assert.deepEqual(r.symbols.map((s) => `${s.kind}:${s.parent ? `${s.parent}.` : ''}${s.name}`), ['class:Engine', 'method:Engine.run', 'function:start']);
  assert.deepEqual(r.imported_by, ['app.py', 'tests/test_core.py']);
  assert.deepEqual(r.tests, ['tests/test_core.py']);
});

test('graph build: saves a cache and re-parses only changed files; a query never writes', () => {
  const dir = setup();
  assert.equal(cli(dir, ['graph', 'find', 'parse']).code, 0);
  assert.equal(fs.existsSync(cache(dir)), false, 'a query writes nothing');
  const b1 = cli(dir, ['graph', 'build']).json;
  assert.equal(b1.ok, true);
  assert.equal(b1.files, 7);
  assert.equal(b1.parsed, 7);
  assert.equal(cli(dir, ['graph', 'build']).json.parsed, 0);
  fs.writeFileSync(path.join(dir, 'src/b.js'), "const { parse } = require('./a');\nfunction twice(s) { return parse(parse(s)); }\n");
  const before = fs.statSync(cache(dir)).mtimeMs;
  const q = cli(dir, ['graph', 'find', 'twice']).json;
  assert.deepEqual(q.definitions.map((d) => d.file), ['src/b.js'], 'a query sees the edit');
  assert.equal(fs.statSync(cache(dir)).mtimeMs, before, 'and still writes nothing');
  assert.equal(cli(dir, ['graph', 'build']).json.parsed, 1);
});

test('graph: graph.enabled false turns every query off', () => {
  const dir = setup();
  fs.appendFileSync(path.join(dir, '.sir', 'config.yaml'), 'graph:\n  enabled: false\n');
  for (const args of [['graph', 'find', 'parse'], ['graph', 'file', 'src/a.js'], ['graph', 'build'], ['graph', 'hot']]) {
    const r = cli(dir, args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.json.reason, /graph\.enabled is false/);
  }
});

test('graph hot: files ranked by how many tasks changed them, then by reads, from receipts and the gate log', () => {
  const dir = setup();
  const runs = path.join(dir, '.sir', 'runs');
  fs.mkdirSync(path.join(runs, 'receipts'), { recursive: true });
  fs.writeFileSync(path.join(runs, 'receipts', 'DEMO-001.json'), JSON.stringify({ files_changed: ['src/a.js', 'work/tasks/DEMO-001.md'] }));
  fs.writeFileSync(path.join(runs, 'receipts', 'DEMO-002.json'), JSON.stringify({ files_changed: ['src/a.js', 'gone.js'] }));
  const read = (p) => JSON.stringify({ tool: 'Read', input: `file_path=${p}` });
  fs.writeFileSync(path.join(runs, 'policy-decisions.jsonl.1'), [read(path.join(dir, 'app.py')), read(path.join(dir, '.claude/worktrees/x/app.py'))].join('\n') + '\n');
  fs.writeFileSync(path.join(runs, 'policy-decisions.jsonl'), [read(path.join(dir, 'src/b.js')), read('/elsewhere/x.js')].join('\n') + '\n');
  assert.deepEqual(cli(dir, ['graph', 'hot']).json.files, [
    { file: 'src/a.js', tasks_changed: 2, reads: 0 },
    { file: 'app.py', tasks_changed: 0, reads: 2 },
    { file: 'src/b.js', tasks_changed: 0, reads: 1 },
  ]);
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'parse', goal: 'Make parse in src/a.js trim tabs too.', inputs: 'src/a.js', plan: '1. edit', acceptance_criteria: ['parse("\\tx") returns "x"'] })]).code, 0);
  const g = cli(dir, ['task', 'begin', 'DEMO-001', '--session', 's1']).json.graph;
  assert.deepEqual(g, { enabled: true, hot: ['src/a.js', 'app.py', 'src/b.js'] });
});

test('graph: the surveyor, implementer and /sir:do are told to use it', () => {
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  assert.match(read('agents/surveyor.md'), /graph find <name>[\s\S]*graph file <path>/);
  assert.match(read('agents/implementer.md'), /graph find <name> --cwd <worktree>/);
  assert.match(read('skills/do/SKILL.md'), /`graph\.hot`/);
  assert.match(read('skills/do/SKILL.md'), /sir graph find <name> --cwd <dir>/);
});
