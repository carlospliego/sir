#!/usr/bin/env node
'use strict';
// Compares books written from the same spec with different models and effort (e2e book-write-compare
// runs, logged with --log). Blind: judges see "Story 1" and "Story 2", never the settings.
//   rubric   — each book scored 1-10 on prose, character, plot, pacing, continuity and spec fidelity
//              (median of --votes judges);
//   audit    — a whole-book pass listing every contradiction it can quote (mean count of 2 passes);
//   pairwise — every pair of books from different settings, in both orders (position bias cancels):
//              which is the better book, overall and per dimension; win rate per setting.
// Then one table per setting: cost, time, rubric medians, contradictions, win rate.
//
//   node scripts/book-compare.js --log <runs.jsonl> [--case book-write-compare] [--judge opus] [--votes 3]
//        [--out <dir>] [--parallel 4]
//   node scripts/book-compare.js --run <label>=<workspace> --run <label>=<workspace> ...
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const DIMS = ['prose', 'character', 'plot', 'pacing', 'continuity', 'spec_fidelity'];

// The finished book of a workspace: the compiled manuscript, else its chapters in order.
function manuscript(cwd) {
  const books = path.join(cwd, 'books');
  const slug = fs.existsSync(books) && fs.readdirSync(books).find((d) => fs.existsSync(path.join(books, d, 'manuscript')));
  if (!slug) return null;
  const dir = path.join(books, slug, 'manuscript');
  const spec = fs.existsSync(path.join(books, slug, 'spec.md')) ? fs.readFileSync(path.join(books, slug, 'spec.md'), 'utf8') : '';
  if (fs.existsSync(path.join(dir, 'book.md'))) return { spec, text: fs.readFileSync(path.join(dir, 'book.md'), 'utf8') };
  const chs = fs.readdirSync(dir).filter((f) => /^ch-\d+\.md$/.test(f)).sort();
  return chs.length ? { spec, text: chs.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n\n') } : null;
}

// The last fenced JSON block of a judge's answer (the reasoning comes first), or null.
function lastJson(out) {
  const blocks = [...String(out || '').matchAll(/```json\s*([\s\S]*?)```/g)];
  for (const b of blocks.reverse()) { try { return JSON.parse(b[1]); } catch { /* try an earlier block */ } }
  return null;
}

const median = (xs) => { const s = xs.filter((x) => typeof x === 'number').sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// Win rate per label over pairwise verdicts {a, b, winner: 'a'|'b'|'tie'} (a tie is half a win each).
function winRates(verdicts) {
  const t = {};
  for (const v of verdicts) {
    for (const k of [v.a, v.b]) t[k] = t[k] || { wins: 0, games: 0 };
    t[v.a].games++; t[v.b].games++;
    if (v.winner === 'tie') { t[v.a].wins += 0.5; t[v.b].wins += 0.5; } else t[v.winner === 'a' ? v.a : v.b].wins++;
  }
  return Object.fromEntries(Object.entries(t).map(([k, x]) => [k, { ...x, rate: x.games ? x.wins / x.games : null }]));
}

// Pairs of books from different settings, each in both orders.
function pairings(books) {
  const out = [];
  for (let i = 0; i < books.length; i++) for (let j = i + 1; j < books.length; j++) {
    if (books[i].label === books[j].label) continue;
    out.push([books[i], books[j]], [books[j], books[i]]);
  }
  return out;
}

const RUBRIC = (spec, text) => `You are a demanding literary editor. Read the author's spec and the finished story, then score the story from 1 (poor) to 10 (publishable at the level of the best comparable titles) on each dimension:
- prose: sentence craft, concreteness, rhythm, freshness; no cliché or filler
- character: interiority, motive, distinct voices, change
- plot: causality, mystery and its payoff, stakes
- pacing: scenes earn their length; no sag, no rush
- continuity: facts, times, places, objects and knowledge consistent across the whole story
- spec_fidelity: delivers every Must, breaks no Never, matches the ending and voice
Be strict and use the whole scale. Give two or three sentences of reasons, then end with one fenced json block:
\`\`\`json
{"prose": 0, "character": 0, "plot": 0, "pacing": 0, "continuity": 0, "spec_fidelity": 0}
\`\`\`

<spec>
${spec}
</spec>

<story>
${text}
</story>`;

const AUDIT = (text) => `Read this whole story and list every contradiction a careful reader could catch: two passages that cannot both be true as written (a date, a count, an age, where someone is, who holds what, who knows what when, a person's sex or role). Quote both passages for each. Do not list matters of taste. End with one fenced json block:
\`\`\`json
{"contradictions": [{"a": "first quote", "b": "second quote", "why": "..."}]}
\`\`\`

<story>
${text}
</story>`;

const PAIR = (spec, one, two) => `Two stories were written from the same author's spec. Compare them as a demanding literary editor choosing which to publish. For each dimension say which is better (1, 2, or tie): prose, character, plot, pacing, continuity, spec_fidelity; then overall. Give a few sentences of reasons first, then end with one fenced json block:
\`\`\`json
{"prose": "1", "character": "2", "plot": "tie", "pacing": "1", "continuity": "1", "spec_fidelity": "tie", "overall": "1"}
\`\`\`

<spec>
${spec}
</spec>

<story_1>
${one}
</story_1>

<story_2>
${two}
</story_2>`;

function ask(model, prompt) {
  return new Promise((resolve) => {
    const ch = spawn('claude', ['-p', '--model', model, '--max-turns', '1', '--tools', ''], { stdio: ['pipe', 'pipe', 'ignore'] });
    let out = '';
    ch.stdout.on('data', (d) => { out += d; });
    ch.on('close', () => resolve(out));
    ch.stdin.end(prompt);
  });
}

// One judge call with one retry when no JSON comes back; null if it never does.
async function judge(model, prompt) {
  for (let i = 0; i < 2; i++) { const j = lastJson(await ask(model, prompt)); if (j) return j; }
  return null;
}

async function pool(tasks, n) {
  const out = new Array(tasks.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, tasks.length) }, async () => { while (next < tasks.length) { const i = next++; out[i] = await tasks[i](); } }));
  return out;
}

const side = (v) => (v === '1' || v === 1 ? 'a' : v === '2' || v === 2 ? 'b' : 'tie');

function table(rows) {
  const head = ['setting', 'books', 'cost $', 'minutes', ...DIMS, 'contradictions', 'win rate'];
  const fmt = (x, d = 1) => (x == null ? '—' : typeof x === 'number' ? x.toFixed(d) : String(x));
  return [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`,
    ...rows.map((r) => `| ${[r.label, r.books, fmt(r.cost, 2), fmt(r.minutes, 0), ...DIMS.map((d) => fmt(r.rubric[d])), fmt(r.contradictions), r.win == null ? '—' : `${Math.round(r.win * 100)}%`].join(' | ')} |`)].join('\n');
}

async function main(argv) {
  const flag = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : d; };
  const model = flag('judge', 'opus');
  const votes = parseInt(flag('votes', '3'), 10);
  const par = parseInt(flag('parallel', '4'), 10);
  const out = path.resolve(flag('out', 'book-compare'));
  let runs = argv.flatMap((a, i) => (a === '--run' ? [argv[i + 1]] : [])).map((s) => { const [label, cwd] = s.split('='); return { label, cwd }; });
  if (flag('log', null)) {
    const kase = flag('case', 'book-write-compare');
    runs = runs.concat(fs.readFileSync(flag('log'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
      .filter((r) => r.case === kase && !r.interrupted && !r.error).map((r) => ({ ...r, label: r.label || [r.model, r.effort, r.models].filter(Boolean).join(' ') })));
  }
  const books = runs.map((r) => ({ ...r, book: manuscript(r.cwd) })).filter((r) => r.book);
  if (books.length < 2) { console.error(`need at least two finished books (found ${books.length})`); process.exit(2); }
  books.forEach((b, i) => { b.id = `${b.label}#${i + 1}`; });
  console.error(`judging ${books.length} books (${new Set(books.map((b) => b.label)).size} settings) with ${model}`);

  const rub = await pool(books.flatMap((b) => Array.from({ length: votes }, () => async () => ({ id: b.id, s: await judge(model, RUBRIC(b.book.spec, b.book.text)) }))), par);
  const aud = await pool(books.flatMap((b) => [0, 1].map(() => async () => ({ id: b.id, s: await judge(model, AUDIT(b.book.text)) }))), par);
  const prs = await pool(pairings(books).map(([x, y]) => async () => ({ x, y, s: await judge(model, PAIR(x.book.spec, x.book.text, y.book.text)) })), par);

  const verdicts = prs.filter((p) => p.s).map((p) => ({ a: p.x.label, b: p.y.label, winner: side(p.s.overall), dims: Object.fromEntries(DIMS.map((d) => [d, side(p.s[d])])) }));
  const wins = winRates(verdicts);
  const labels = [...new Set(books.map((b) => b.label))];
  const rows = labels.map((label) => {
    const mine = books.filter((b) => b.label === label);
    const ids = new Set(mine.map((b) => b.id));
    const scores = rub.filter((r) => ids.has(r.id) && r.s).map((r) => r.s);
    const counts = aud.filter((r) => ids.has(r.id) && r.s && Array.isArray(r.s.contradictions)).map((r) => r.s.contradictions.length);
    return { label, books: mine.length, cost: mean(mine.map((b) => b.cost_usd).filter((x) => x != null)), minutes: mean(mine.map((b) => b.seconds).filter((x) => x != null)) / 60 || null,
      rubric: Object.fromEntries(DIMS.map((d) => [d, median(scores.map((s) => s[d]))])), contradictions: mean(counts), win: wins[label] ? wins[label].rate : null };
  }).sort((a, b) => (b.win || 0) - (a.win || 0));

  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'compare.json'), JSON.stringify({ judge: model, votes, books: books.map((b) => ({ id: b.id, label: b.label, cwd: b.cwd })), rows, rubric: rub, audit: aud, verdicts }, null, 2));
  const md = `# Book comparison\n\nJudge: ${model}, ${votes} rubric votes per book, 2 audits per book, ${verdicts.length} blind pairwise verdicts (both orders).\n\n${table(rows)}\n`;
  fs.writeFileSync(path.join(out, 'compare.md'), md);
  console.log(md);
}

if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e); process.exit(1); });
module.exports = { manuscript, lastJson, median, winRates, pairings, table, DIMS };
