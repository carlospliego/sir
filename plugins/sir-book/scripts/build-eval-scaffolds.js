#!/usr/bin/env node
'use strict';
// Eval cases may only reference files inside their own directory, so book-repo scaffolds are
// generated into each case as scaffold.sh. A case opts in with `scaffold.from`:
//   "<base> [init] [author] [spec] [outline] [chapters:N]"
//   init     — snapshot of `sir kit add <kit> && sir init apply --kit book` (the core CLI, at build time)
//   author   — the fixture author context (author/), as /sir-book:init-author leaves it
//   spec     — book.js new + the fixture spec, accepted (books/lantern-keeper/spec.md)
//   outline  — fixture bible + outline + chapter contracts (via book.js contracts + sir task import)
//   chapters:N — the fixture's first N chapters drafted, checked off and summarized (gates passed)
//   book2    — a series: lantern-keeper becomes book 1 of "lantern" (its end-of-book ledger saved) and
//              the-second-tide is book 2, outlined, drafted and checked off (gates passed)
// Then the case's scaffold.extra.sh, if any.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SIR = path.join(ROOT, '..', 'sir', 'bin', 'sir.js');
const SRC = path.join(__dirname, 'eval-scaffolds');
const FIX = path.join(__dirname, 'eval-fixtures');
const commit = 'git -c user.name=eval -c user.email=eval@example.com';
const env = { ...process.env, GIT_AUTHOR_NAME: 'eval', GIT_AUTHOR_EMAIL: 'eval@example.com', GIT_COMMITTER_NAME: 'eval', GIT_COMMITTER_EMAIL: 'eval@example.com' };

function heredocs(dir, files) {
  return files.map((f) => `mkdir -p "$(dirname '${f}')"\ncat > '${f}' <<'SIR_EOF'\n${fs.readFileSync(path.join(dir, f), 'utf8').replace(/\n$/, '')}\nSIR_EOF`).join('\n');
}
function changed(dir) {
  return execFileSync('git', ['ls-files', '--others', '--modified', '--exclude-standard'], { cwd: dir, encoding: 'utf8' }).split('\n').filter(Boolean);
}
function step(dir, label) {
  const files = changed(dir);
  const out = `\n# --- ${label} ---\n${heredocs(dir, files)}\n${commit} add -A\n${commit} commit -q -m "${label}"\n`;
  execFileSync('git', ['add', '-A'], { cwd: dir, env });
  execFileSync('git', ['commit', '-q', '-m', label], { cwd: dir, env });
  return out;
}
const sir = (dir, ...a) => execFileSync(process.execPath, [SIR, ...a], { cwd: dir, encoding: 'utf8', env });
const book = (dir, ...a) => execFileSync(process.execPath, [path.join(dir, '.sir/kits/book/bin/book.js'), ...a], { cwd: dir, encoding: 'utf8' });
function copyFixture(dir, sub) {
  const base = path.join(FIX, sub);
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(base)) { const rel = path.relative(base, f); fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.copyFileSync(f, path.join(dir, rel)); }
}

function build(base, opts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sir-book-scaffold-'));
  execFileSync('bash', [path.join(SRC, `${base}.sh`)], { cwd: dir, stdio: 'ignore' });
  let script = '';
  if (opts.includes('init')) {
    sir(dir, 'kit', 'add', path.join(ROOT, 'kit'));
    sir(dir, 'init', 'apply', '--kit', 'book', '--json', '{"name":"lantern-keeper"}');
    script += step(dir, 'sir init (book kit)');
  }
  if (opts.includes('author')) { copyFixture(dir, 'author'); script += step(dir, 'author context'); }
  if (opts.includes('spec')) {
    book(dir, 'new', '--title', 'The Lantern Keeper', '--slug', 'lantern-keeper');
    copyFixture(dir, 'spec');
    fs.rmSync(path.join(dir, 'books/lantern-keeper/spec.draft.md'));
    script += step(dir, 'book spec');
  }
  if (opts.includes('outline')) {
    copyFixture(dir, 'outline');
    const { contracts } = JSON.parse(book(dir, 'contracts'));
    const imp = JSON.parse(sir(dir, 'task', 'import', '--json', JSON.stringify({ tasks: contracts })));
    book(dir, 'set-tasks', '--json', JSON.stringify(imp.map));
    script += step(dir, 'outline + chapter contracts');
  }
  const ch = opts.find((o) => o.startsWith('chapters:'));
  if (ch) {
    const n = parseInt(ch.slice(9), 10);
    copyFixture(dir, 'chapters');
    fs.rmSync(path.join(dir, 'state.json'));
    const pad = (i, w) => String(i).padStart(w, '0');
    for (let i = n + 1; i <= 20; i++) for (const f of [`books/lantern-keeper/manuscript/ch-${pad(i, 2)}.md`, `books/lantern-keeper/summaries/ch-${pad(i, 2)}.md`]) if (fs.existsSync(path.join(dir, f))) fs.rmSync(path.join(dir, f));
    // The bible as the bible-keeper would have left it after chapter N; contracts verified and done.
    const yaml = require(path.join(ROOT, 'kit', 'lib', 'yaml'));
    const st = JSON.parse(fs.readFileSync(path.join(FIX, 'chapters', 'state.json'), 'utf8'));
    fs.writeFileSync(path.join(dir, 'books/lantern-keeper/bible/timeline.yaml'), yaml.stringify({ events: st.timeline.filter((e) => e.chapter <= n) }));
    const th = yaml.parse(fs.readFileSync(path.join(dir, 'books/lantern-keeper/bible/threads.yaml'), 'utf8'));
    for (const t of th.threads) if (st.paid[t.id] != null && st.paid[t.id] <= n) t.paid = st.paid[t.id];
    fs.writeFileSync(path.join(dir, 'books/lantern-keeper/bible/threads.yaml'), yaml.stringify(th));
    for (let i = 1; i <= n; i++) {
      const id = `CH-${pad(i, 3)}`;
      const f = path.join(dir, 'work', 'tasks', `${id}.md`);
      fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^- \[ \] /gm, '- [x] ').replace(/\n## Depends on/, '\nAll criteria verified 2026-10-17.\n\n## Depends on'));
      sir(dir, 'task', 'done', id);
    }
    script += step(dir, `chapters 1-${n} drafted`);
  }
  if (opts.includes('book2')) {
    copyFixture(dir, 'book2');
    const spec = path.join(dir, 'books/lantern-keeper/spec.md');
    fs.writeFileSync(spec, fs.readFileSync(spec, 'utf8').replace(/^series: null$/m, 'series: lantern\nseries_order: 1'));
    const { contracts } = JSON.parse(book(dir, 'contracts', '--book', 'the-second-tide'));
    const imp = JSON.parse(sir(dir, 'task', 'import', '--json', JSON.stringify({ tasks: contracts.map((c) => ({ ...c, title: `The Second Tide — ${c.title}` })) })));
    book(dir, 'set-tasks', '--book', 'the-second-tide', '--json', JSON.stringify(imp.map));
    for (const id of Object.values(imp.map)) {
      const f = path.join(dir, 'work', 'tasks', `${id}.md`);
      fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^- \[ \] /gm, '- [x] ').replace(/\n## Depends on/, '\nAll criteria verified 2026-10-17.\n\n## Depends on'));
      sir(dir, 'task', 'done', id);
    }
    book(dir, 'use', 'the-second-tide');
    script += step(dir, 'series: book 2 drafted');
  }
  fs.rmSync(dir, { recursive: true, force: true });
  return script;
}

let count = 0;
// Live-only cases (evals-live/, run only when named) are generated the same way.
for (const EVALS of ['evals', 'evals-live'].map((d) => path.join(ROOT, d)).filter((d) => fs.existsSync(d))) for (const c of fs.readdirSync(EVALS)) {
  const from = path.join(EVALS, c, 'scaffold.from');
  if (!fs.existsSync(from)) continue;
  const [base, ...opts] = fs.readFileSync(from, 'utf8').trim().split(/\s+/);
  let script = `#!/usr/bin/env bash\n# GENERATED by scripts/build-eval-scaffolds.js from scripts/eval-scaffolds/${base}.sh — do not edit.\nset -euo pipefail\n`;
  script += fs.readFileSync(path.join(SRC, `${base}.sh`), 'utf8').replace(/^#!.*\n/, '').replace(/^set -euo pipefail\n/m, '');
  script += build(base, opts);
  const extra = path.join(EVALS, c, 'scaffold.extra.sh');
  if (fs.existsSync(extra)) script += `\n# --- case-specific setup ---\n${fs.readFileSync(extra, 'utf8').replace(/^#!.*\n/, '')}`;
  fs.writeFileSync(path.join(EVALS, c, 'scaffold.sh'), script, { mode: 0o755 });
  count++;
}
console.log(`generated ${count} scaffold(s)`);
