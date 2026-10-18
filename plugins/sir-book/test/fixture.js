'use strict';
// A tiny, clean three-chapter book in an author repo. Tests copy it and seed one defect at a time.
// Keys are book-relative ('spec.md', 'bible/…', 'manuscript/…'); `at()` places them under books/<slug>/,
// and keys starting with author/, series/, books/, work/ or .sir/ are repo paths as they are.
const fs = require('fs');
const os = require('os');
const path = require('path');

const FILES = {
  'spec.md': `---
title: The Lantern Keeper
target_words: 360
pov: third-limited
tense: past
---
# The Lantern Keeper — spec

## Premise
A young keeper must decide whether to relight the harbour lantern that drowned her father.
`,
  'outline.yaml': `title: The Lantern Keeper
target_words: 360
acts:
  - { n: 1, title: The dark harbour, chapters: [1, 2] }
  - { n: 2, title: The light, chapters: [3] }
chapters:
  - { n: 1, task: LK-001, title: The letter, words: [80, 220], pov: mara, plants: [t-letter, t-key], pays: [], beats: ["Mara finds her father's letter and does not open it", "Petra tells Mara the letter was left for her"] }
  - { n: 2, task: LK-002, title: The key, words: [80, 220], pov: mara, plants: [], pays: [t-key], beats: ["Petra is buried and Tobin stands with Mara", "Mara opens the letter and finds the key and the note", "The key opens the tin box under the boards"] }
  - { n: 3, task: LK-003, title: The light, words: [80, 220], pov: mara, plants: [], pays: [t-letter], beats: ["Mara reads the logbook and learns the cable was cut", "Mara relights the lantern"] }
`,
  'bible/characters.yaml': `characters:
  - id: mara
    name: Mara Voss
    aliases: [Mara]
    facts: { eyes: green }
  - id: tobin
    name: Tobin Hale
    aliases: [Tobin]
    facts: { hair: red }
  - id: petra
    name: Petra
    exit: { chapter: 2, how: dies }
`,
  'bible/world.yaml': `entries:
  - { name: Kestrel Bay }
  - { name: Lantern Rock }
`,
  'bible/timeline.yaml': `events:
  - { id: arrival, chapter: 1, at: 1890-10-01, label: Mara finds the letter }
  - { id: funeral, chapter: 2, at: 1890-10-03, label: Petra is buried }
  - { id: relight, chapter: 3, at: 1890-10-05, label: The lantern burns again }
`,
  'bible/threads.yaml': `threads:
  - { id: t-letter, title: Father's letter, planted: 1, due: 3, paid: 3 }
  - { id: t-key, title: The brass key, planted: 1, due: 2, paid: 2 }
`,
  'bible/glossary.yaml': `terms:
  - { term: Kestrel Bay, forbid: [Kestral Bay] }
allow: []
`,
  'bible/style.md': `# Style

## Banned
- suddenly
- a shiver ran down her spine
`,
  'manuscript/ch-01.md': `# Chapter 1 — The letter

Mara Voss climbed the cliff path above Kestrel Bay with the wind tearing at her coat. The cottage at the top had been empty for a month, and the door swelled in its frame when she pushed it. On the table, under a cracked saucer, lay an envelope addressed to her in her father's careful hand.

She did not open it. She turned it over twice, felt the hard shape of a brass key inside, and set it back beneath the saucer. Through the window, Lantern Rock stood black against the evening, its great lamp cold since the night he drowned.

Old Petra watched from the doorway of the next cottage, her shawl pulled tight. "He left that for you," she called. Mara's green eyes stung in the wind, and she did not answer.
`,
  'manuscript/ch-02.md': `# Chapter 2 — The key

They buried Petra two days later on the hill behind the chapel. Tobin Hale stood beside Mara at the graveside, his red hair dark with rain, turning his cap in his hands as the vicar spoke.

Afterwards he walked her home. At the cottage she finally broke the seal. The key fell into her palm, and the note beneath it held only six words: the lamp room, under the boards.

Tobin knelt and pried up the loose plank by the hearth while she held the candle. There was nothing below but dust and an old tin box, locked, its lid stamped with the harbour crest. The key fitted it perfectly.
`,
  'manuscript/ch-03.md': `# Chapter 3 — The light

Inside the tin lay her father's logbook. The last entry, written the night he died, named the ship that had cut the lantern's cable for salvage money. It had not been the storm at all.

Mara read the page until the candle guttered. Then she took the oil can from the shed, rowed out to Lantern Rock in the grey morning, and climbed the iron ladder to the lamp room.

When the wick caught, the lens threw a long gold beam across Kestrel Bay. Down on the quay, Tobin raised his arm. She kept the flame burning through the whole of that night, and every night after.
`,
};

const SLUG = 'lantern-keeper';
const REPO = /^(author|series|books|work|\.sir)\//;
const at = (rel, slug = SLUG) => (REPO.test(rel) ? rel : `books/${slug}/${rel}`);

function makeBook(overrides = {}, { slug = SLUG, dir = null } = {}) {
  dir = dir || fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sir-book-')));
  const files = {};
  for (const [rel, content] of [...Object.entries(FILES), ...Object.entries(overrides)]) files[at(rel, slug)] = content;
  for (const [rel, content] of Object.entries(files)) {
    if (content == null) continue;
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  }
  return dir;
}

module.exports = { FILES, makeBook, at, SLUG };
