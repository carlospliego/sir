'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const yaml = require('../lib/yaml');
const quote = require('../lib/quote');
const review = require('../lib/review');
const { initRepo, cli, tmpdir } = require('./helpers');

const PAGE = '# Onboarding\n\n## Access\nAsk for repository access in the #access channel;\nsomeone from the platform team will add you within a day.\n\n## Who to ask\nYour team lead, Ana Ruiz, answers “anything at all.”\n';

test('quote check: verbatim passes across line breaks and typography; paraphrase, invention and wrong place fail', () => {
  const dir = tmpdir();
  fs.writeFileSync(path.join(dir, 'p.md'), PAGE);
  const q = (quote_, line) => quote.check({ cwd: dir, file: 'p.md', line, quote: quote_ });
  assert.equal(q('Ask for repository access in the #access channel; someone from the platform team', 4).ok, true);
  assert.equal(q('"Your team lead, Ana Ruiz, answers "anything at all.""', 8).ok, true, 'straight vs curly quotes and wrapping quote marks');
  assert.match(q('Request repository access in the #access channel', 4).reason, /not in p\.md/, 'paraphrase');
  assert.match(q('Ana Ruiz runs the weekly retro', 8).reason, /not in p\.md/, 'invention');
  assert.match(q('Ask for repository access in the #access channel', 20).reason, /at line 4, not near line 20/);
  assert.match(q('Ana', 8).reason, /shorter than/);
  assert.match(quote.check({ cwd: dir, file: 'nope.md', quote: 'whatever is long enough' }).reason, /does not exist/);
  assert.equal(cli(dir, ['verify', 'quote-check', '--file', 'p.md', '--line', '4', '--quote', 'Ask for repository access in the #access channel']).code, 0);
});

// A repo whose kit judges by quote (the notes kit shape used by the live eval).
function quoteRepo() {
  const dir = initRepo();
  const k = path.join(dir, '.sir', 'kits', 'notes');
  fs.mkdirSync(k, { recursive: true });
  fs.writeFileSync(path.join(k, 'kit.yaml'), 'id: notes\ntitle: Notes\nversion: 1\nproducer: { agent: null, isolation: branch, branch: notes/draft }\nverify: { judge: quote, trivial: null }\n');
  fs.mkdirSync(path.join(k, 'review', 'profiles'), { recursive: true });
  fs.mkdirSync(path.join(k, 'review', 'specialists', 'page'), { recursive: true });
  fs.writeFileSync(path.join(k, 'review', 'profiles', 'page.yaml'), 'id: page\ntitle: Page review\ndocuments: true\nspecialists:\n  - { id: clarity, title: Clarity, categories: [unclear], proof: "the sentence quoted" }\n');
  fs.writeFileSync(path.join(k, 'review', 'specialists', 'page', 'clarity.md'), '# Clarity\n');
  const f = path.join(dir, '.sir', 'config.yaml');
  const c = yaml.parse(fs.readFileSync(f, 'utf8'));
  c.kit = 'notes';
  fs.writeFileSync(f, yaml.stringify(c));
  fs.mkdirSync(path.join(dir, 'docs'));
  fs.writeFileSync(path.join(dir, 'docs', 'onboarding.md'), PAGE);
  const contract = { title: 'Onboarding page', goal: 'One page with access and who to ask.', plan: 'Write it', acceptance_criteria: ['The page explains that access is requested in the #access channel', 'The page names the team lead, Ana Ruiz'] };
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]).json.ok, true);
  return dir;
}

test('verify record (judge: quote): a PASS with a paraphrased or missing quote is recorded as FAIL; verbatim PASS stays PASS', () => {
  const dir = quoteRepo();
  assert.equal(cli(dir, ['verify', 'plan', 'DEMO-001']).json.judge, 'quote');
  const results = [
    { index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'Access section', file: 'docs/onboarding.md', line: 4, quote: 'Ask for repository access in the #access channel' },
    { index: 2, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'Who to ask', file: 'docs/onboarding.md', line: 8, quote: 'Ana Ruiz is your team lead and answers anything' },
  ];
  const r = cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify({ results })]);
  assert.equal(r.json.all_pass, false);
  assert.deepEqual(r.json.failing, [2]);
  const acs = JSON.parse(fs.readFileSync(path.join(dir, 'work/tasks/DEMO-001.acs.json'), 'utf8')).runs[0].results;
  assert.equal(acs[0].quote_check, 'passed');
  assert.equal(acs[1].quote_check, 'failed');
  assert.equal(acs[1].verdict, 'FAIL');
  assert.match(acs[1].evidence, /^\[quote check failed: the quoted passage is not in docs\/onboarding\.md/);
  // Re-verify AC2 with the verbatim passage: now everything passes.
  const fix = [{ ...results[1], quote: 'Your team lead, Ana Ruiz, answers' }];
  assert.equal(cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify({ results: fix, partial: true })]).json.all_pass, true);
  // No quote at all on a PASS fails too.
  const none = [{ ...results[0], quote: undefined }];
  assert.deepEqual(cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify({ results: none, partial: true })]).json.failing, [1]);
});

test('software kit (judge: evidence) records PASS without quotes, unchanged', () => {
  const dir = initRepo();
  cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'X thing', goal: 'Make the thing exist for callers.', plan: 'Add it', acceptance_criteria: ['`node -e 0` exits 0'] })]);
  assert.equal(cli(dir, ['verify', 'plan', 'DEMO-001']).json.judge, 'evidence');
  const r = cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify({ results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'exit 0' }] })]);
  assert.equal(r.json.all_pass, true);
});

test('review add (judge: quote): findings whose evidence is not verbatim are sent back', () => {
  const dir = quoteRepo();
  const ctx = require('../lib/work').context(dir);
  const meta = review.init({ cwd: dir, runsRoot: ctx.runs, profileId: 'page', kind: 'paths', paths: ['docs'], defaultBranch: 'main', work: 'work', kit: ctx.kit });
  assert.equal(meta.judge, 'quote');
  const finding = (evidence) => ({ severity: 'medium', confidence: 'likely', category: 'unclear', root_issue: 'vague-access', title: 'Access step is vague', file: 'docs/onboarding.md', line_range: [4, 5], evidence, impact: 'New joiners do not know who adds them', source: 'llm' });
  const ret = (evidence) => ({ specialist: 'clarity', pass: 1, findings: [finding(evidence)], coverage: [{ category: 'unclear', status: 'checked-issues-found', searches: [], files_examined: 1 }] });
  const bad = review.addFindings({ runsRoot: ctx.runs, profileId: 'page', id: meta.run_id, ret: ret('Request access somewhere in Slack') });
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0], /not in docs\/onboarding\.md/);
  assert.equal(review.addFindings({ runsRoot: ctx.runs, profileId: 'page', id: meta.run_id, ret: ret('someone from the platform team will add you within a day') }).ok, true);
});

test('chunked specialists: chunks in order, handoff stored, next chunk advances', () => {
  const dir = quoteRepo();
  const k = path.join(dir, '.sir', 'kits', 'notes');
  fs.writeFileSync(path.join(k, 'review', 'profiles', 'page.yaml'), 'id: page\ntitle: Page review\ndocuments: true\nspecialists:\n  - { id: clarity, title: Clarity, categories: [unclear], proof: "q", agent: "notes:reader", chunk_size: 2, chunk_glob: "docs/*.md" }\n');
  for (const n of ['a', 'b', 'c']) fs.writeFileSync(path.join(dir, 'docs', `${n}.md`), `# ${n}\n`);
  const ctx = require('../lib/work').context(dir);
  const meta = review.init({ cwd: dir, runsRoot: ctx.runs, profileId: 'page', kind: 'paths', paths: ['docs'], defaultBranch: 'main', work: 'work', kit: ctx.kit });
  let c = review.chunks({ runsRoot: ctx.runs, profileId: 'page', id: meta.run_id, specialist: 'clarity' });
  // A starting handoff (a series' previous book) is seeded into the file the first chunk reads.
  review.seed({ runsRoot: ctx.runs, profileId: 'page', id: meta.run_id, specialist: 'clarity', handoff: { seen: ['prequel'] } });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, c.handoff_file), 'utf8')).handoff, { seen: ['prequel'] });
  assert.equal(c.agent, 'notes:reader');
  assert.deepEqual(c.chunks, [['docs/a.md', 'docs/b.md'], ['docs/c.md', 'docs/onboarding.md']]);
  assert.deepEqual(c.next.files, ['docs/a.md', 'docs/b.md']);
  const cov = [{ category: 'unclear', status: 'checked-clean', searches: [], files_examined: 2 }];
  assert.equal(review.addFindings({ runsRoot: ctx.runs, profileId: 'page', id: meta.run_id, ret: { specialist: 'clarity', pass: 1, findings: [], coverage: cov, chunk: ['docs/a.md', 'docs/b.md'], handoff: { seen: ['a', 'b'] } } }).ok, true);
  c = review.chunks({ runsRoot: ctx.runs, profileId: 'page', id: meta.run_id, specialist: 'clarity' });
  assert.equal(c.next.index, 1);
  assert.throws(() => review.seed({ runsRoot: ctx.runs, profileId: 'page', id: meta.run_id, specialist: 'clarity', handoff: {} }), /seed it before its first/);
  // The ledger is read from its file by the next chunk's agent, never pasted through the orchestrator.
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, c.handoff_file), 'utf8')).handoff, { seen: ['a', 'b'] });
  assert.equal(c.handoff, undefined);
  review.addFindings({ runsRoot: ctx.runs, profileId: 'page', id: meta.run_id, ret: { specialist: 'clarity', pass: 1, findings: [], coverage: cov, chunk: ['docs/c.md', 'docs/onboarding.md'], handoff: { seen: ['a', 'b', 'c'] } } });
  assert.equal(review.chunks({ runsRoot: ctx.runs, profileId: 'page', id: meta.run_id, specialist: 'clarity' }).next, null);
});
