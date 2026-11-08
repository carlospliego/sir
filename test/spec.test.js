'use strict';
// /sir:spec writes the product spec (what and why) that /sir:plan initiative and /sir:build start from.
// `sir spec check` is the mechanical guardrail for its required sections and testable requirements.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const fm = require('../lib/frontmatter');
const { initRepo, cli, ROOT } = require('./helpers');

const GOOD = `# My Game — spec

## Goal
Players finish a level in one sitting. Success: 60% of new players finish level 1.

## Users and main flows
- A player opens the app, picks a level and plays it.

## Requirements
- R-1: Tapping Play on level select starts the chosen level within 2 s on an iPhone 13. Design: docs/design/level-select.png
- **R-2:** The score screen shows the level's score and best score.

## Decisions already made
- SpriteKit, no third-party physics.

## Non-goals
- Multiplayer.

## Constraints
- No network access.

## Open questions
- None.
`;

function repo(files = {}) { return initRepo({ 'docs/design/level-select.png': 'png', ...files }); }
const write = (dir, rel, text) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); };

test('spec new scaffolds docs/<name>.md or docs/features/<name>.md from the template, never overwriting', () => {
  const dir = repo();
  const a = cli(dir, ['spec', 'new', 'my-game']);
  assert.equal(a.code, 0, a.stdout);
  assert.deepEqual([a.json.path, a.json.created], ['docs/my-game.md', true]);
  const body = fs.readFileSync(path.join(dir, 'docs/my-game.md'), 'utf8');
  for (const h of ['Goal', 'Users and main flows', 'Requirements', 'Decisions already made', 'Non-goals', 'Constraints', 'Open questions']) assert.match(body, new RegExp(`^## ${h}$`, 'm'));
  fs.writeFileSync(path.join(dir, 'docs/my-game.md'), '# mine\n');
  assert.equal(cli(dir, ['spec', 'new', 'my-game']).json.created, false);
  assert.equal(fs.readFileSync(path.join(dir, 'docs/my-game.md'), 'utf8'), '# mine\n');
  assert.equal(cli(dir, ['spec', 'new', 'scoring', '--feature']).json.path, 'docs/features/scoring.md');
  assert.match(cli(dir, ['spec', 'new', 'My Game']).json.error, /kebab-case/);
});

test('spec check passes a complete spec and counts its requirements', () => {
  const dir = repo();
  write(dir, 'docs/my-game.md', GOOD);
  const r = cli(dir, ['spec', 'check', 'docs/my-game.md']);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual([r.json.ok, r.json.requirements, r.json.errors], [true, 2, []]);
});

test('spec check fails an unfinished scaffold', () => {
  const dir = repo();
  cli(dir, ['spec', 'new', 'my-game']);
  const r = cli(dir, ['spec', 'check', 'docs/my-game.md']);
  assert.equal(r.code, 1);
  assert.match(r.json.errors.join('\n'), /placeholder/);
});

test('spec check names missing sections, unnumbered or duplicate requirements, vague ones and broken design links', () => {
  const dir = repo();
  const bad = GOOD
    .replace(/## Non-goals\n- Multiplayer\.\n\n/, '')
    .replace('- **R-2:** The score screen shows the level\'s score and best score.', '- R-1: Works well.\n- R-3: The game feels fast.\n- Levels are fun.\n- R-4: Pause shows the menu. Design: docs/design/pause.png');
  write(dir, 'docs/my-game.md', bad);
  const r = cli(dir, ['spec', 'check', 'docs/my-game.md']);
  assert.equal(r.code, 1, r.stdout);
  const e = r.json.errors.join('\n');
  assert.match(e, /missing section "## Non-goals"/);
  assert.match(e, /R-1 is used twice/);
  assert.match(e, /R-1: unfalsifiable \("Works well\."\)/);
  assert.match(e, /requirement without an R-n id: "Levels are fun\."/);
  assert.match(e, /R-4: design file docs\/design\/pause\.png does not exist/);
  assert.match(r.json.warnings.join('\n'), /R-3: may be unfalsifiable/);
});

test('spec check warns about open questions and fails a missing file', () => {
  const dir = repo();
  write(dir, 'docs/my-game.md', GOOD.replace('- None.', '- Which ad network?\n- Offline saves?'));
  const r = cli(dir, ['spec', 'check', 'docs/my-game.md']);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.open_questions, 2);
  assert.match(r.json.warnings.join('\n'), /2 open questions/);
  assert.match(cli(dir, ['spec', 'check', 'docs/nope.md']).json.errors.join('\n'), /docs\/nope\.md does not exist/);
});

test('/sir:spec: interviews one question at a time, checks and reviews the spec, never commits, hands off by path', () => {
  const { data, body } = fm.split(fs.readFileSync(path.join(ROOT, 'skills/spec/SKILL.md'), 'utf8'));
  assert.equal(data.name, 'spec');
  assert.match(body, /one at a time/i, 'the interview asks one question at a time');
  assert.match(body, /`sir spec new <name>( \[--feature\])?`/);
  assert.match(body, /`sir spec check <path>`/, 'the mechanical check gates the spec');
  assert.match(body, /skills\/review\/SKILL\.md/, 'the review is /sir:review, followed in this turn');
  assert.match(body, /spec --paths <path>/, 'with the spec profile on the spec file');
  assert.match(body, /\/sir:plan initiative <name>/, 'a new project hands off to the initiative');
  assert.match(body, /\/sir:build docs\/features\/<name>\.md/, 'a new feature hands off to a build');
  assert.doesNotMatch(body, /for risky code/i, 'planning a feature is not optional');
  assert.match(body, /Never commit/i);
  assert.match(body, /no user stories|never writes? (user )?stories/i, 'it is not a third planner');
  const tools = String(data['allowed-tools']).split(/,\s*(?![^()]*\))/).map((t) => t.trim());
  const review = String(fm.split(fs.readFileSync(path.join(ROOT, 'skills/review/SKILL.md'), 'utf8')).data['allowed-tools']).split(/,\s*(?![^()]*\))/).map((t) => t.trim());
  assert.deepEqual(review.filter((t) => !tools.includes(t)), [], 'its allowed-tools cover the review it runs');
});

test('a new repo gets its scaffold as the roadmap\'s first feature, not a hand-written brief', () => {
  const spec = fs.readFileSync(path.join(ROOT, 'skills/spec/SKILL.md'), 'utf8');
  assert.match(spec, /first feature `scaffold`/, '/sir:spec hands a codeless repo to the initiative with a scaffold phase');
  assert.doesNotMatch(spec, /build a scaffold first \(a brief/i, 'no hand-written scaffold brief');
  const plan = fs.readFileSync(path.join(ROOT, 'skills/plan/SKILL.md'), 'utf8');
  const sec = plan.slice(plan.indexOf('## initiative <slug>'), plan.indexOf('## Guardrails'));
  assert.match(sec, /phase 1 .*`scaffold`/i, 'the initiative proposes the scaffold as phase 1 when the repo has no code');
});

test('the spec review has a simplicity lens, and its lenses read product specs (R-n requirements, flows) as well as stories', () => {
  const yaml = require('../lib/yaml');
  const p = yaml.parse(fs.readFileSync(path.join(ROOT, 'review/profiles/spec.yaml'), 'utf8'));
  const s = p.specialists.find((x) => x.id === 'simplicity');
  assert.ok(s, 'a simplicity specialist');
  assert.ok(s.categories.includes('over-engineering') && s.proof, 'with its categories and proof standard');
  const brief = fs.readFileSync(path.join(ROOT, 'review/specialists/spec/simplicity.md'), 'utf8');
  for (const c of s.categories) assert.match(brief, new RegExp('`' + c + '`'), `the brief owns ${c}`);
  for (const id of ['testability', 'completeness', 'consistency']) {
    assert.match(fs.readFileSync(path.join(ROOT, `review/specialists/spec/${id}.md`), 'utf8'), /R-n/, `${id} reads R-n requirements`);
  }
});

test('spec check warns when the goal has no measurable success criterion', () => {
  const dir = repo();
  write(dir, 'docs/my-game.md', GOOD.replace('Players finish a level in one sitting. Success: 60% of new players finish level 1.', 'Players have a great time with the game.'));
  const r = cli(dir, ['spec', 'check', 'docs/my-game.md']);
  assert.equal(r.code, 0, r.stdout);
  assert.match(r.json.warnings.join('\n'), /Goal has no measurable success criterion/);
  write(dir, 'docs/my-game.md', GOOD);
  assert.doesNotMatch(cli(dir, ['spec', 'check', 'docs/my-game.md']).json.warnings.join('\n'), /Goal has no/);
});

test('/sir:spec interviews until every section is answered, including edge cases, data, privacy and devices', () => {
  const body = fs.readFileSync(path.join(ROOT, 'skills/spec/SKILL.md'), 'utf8');
  const step = body.slice(body.indexOf('## Step 3 — Interview'), body.indexOf('## Step 4'));
  assert.ok(step.length > 0, 'the interview is Step 3');
  for (const topic of [/edge cases/i, /fail/i, /data/i, /privacy/i, /devices|platforms/i, /anything else/i]) assert.match(step, topic);
  assert.match(step, /at most 15/i);
  assert.doesNotMatch(step, /at most 10/i);
});

test('/sir:spec shapes the idea before the interview: restate, challenge, 2–3 approaches, the user picks', () => {
  const body = fs.readFileSync(path.join(ROOT, 'skills/spec/SKILL.md'), 'utf8');
  const start = body.indexOf('## Step 2 — Shape');
  assert.ok(start > body.indexOf('## Step 1 — Context'), 'the shape step comes after the context sweep');
  assert.ok(start < body.indexOf('## Step 3 — Interview'), 'and before the interview');
  const step = body.slice(start, body.indexOf('## Step 3'));
  assert.match(step, /restate/i, 'it restates the idea back');
  assert.match(step, /smaller first version/i, 'it challenges the scope');
  assert.match(step, /2–3 approaches/, 'it proposes alternatives');
  assert.match(step, /trade-offs/i);
  assert.match(step, /recommend/i, 'with a recommendation');
  assert.match(step, /Decisions already made/, 'the pick is recorded in the spec');
  assert.match(step, /one at a time/i);
  assert.match(step, /draft/i, 'a draft that already settles the approach is confirmed, not re-brainstormed');
  assert.match(step, /always show/i, 'the shape is shown even when recommendations are taken (found live: it was done silently)');
  const handoff = body.slice(body.indexOf('## Step 7'), body.indexOf('## Guardrails'));
  assert.match(handoff, /Shape:/, 'the hand-off names the approach picked and what was cut');
});

test('/sir:spec ends with an agreed plan: after approval it offers /sir:plan feature in the same session', () => {
  const { data, body } = fm.split(fs.readFileSync(path.join(ROOT, 'skills/spec/SKILL.md'), 'utf8'));
  const approve = body.slice(body.indexOf('## Step 6 — Approve'), body.indexOf('## Guardrails'));
  assert.ok(approve.length > 0, 'Step 6 is Approve');
  assert.match(approve, /\/sir:plan feature <name>/, 'a feature is planned next');
  assert.match(approve, /skills\/plan\/SKILL\.md/, 'by following the plan skill in this turn');
  assert.match(approve, /source/i, 'with the spec as its source');
  assert.match(approve, /recommended/i, 'planning now is the recommended answer');
  const tools = String(data['allowed-tools']).split(/,\s*(?![^()]*\))/).map((t) => t.trim());
  const plan = String(fm.split(fs.readFileSync(path.join(ROOT, 'skills/plan/SKILL.md'), 'utf8')).data['allowed-tools']).split(/,\s*(?![^()]*\))/).map((t) => t.trim());
  assert.deepEqual(plan.filter((t) => !tools.includes(t)), [], 'its allowed-tools cover the plan it runs');
});

test('PDLC.md agrees with /sir:spec: shape first, and a feature is always planned before it is built', () => {
  const pdlc = fs.readFileSync(path.join(ROOT, 'PDLC.md'), 'utf8');
  const step2 = pdlc.slice(pdlc.indexOf('## Step 2: Spec'), pdlc.indexOf('## Step 3'));
  assert.match(step2, /2–3 approaches/, 'Step 2 describes the shape step');
  assert.match(step2, /\/sir:plan feature/, 'Step 2 ends by planning a feature');
});
