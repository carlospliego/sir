'use strict';
const fs = require('fs');
const path = require('path');
const work = require('../../lib/work');
const lessons = require('../../lib/lessons');

module.exports = ({ cmd, readInput, out, cwdOf, today }) => {
  cmd('lessons for', 'Lessons relevant to a task id (JSON)', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const t = work.load(ctx, args[0]);
    const text = t.file ? fs.readFileSync(t.file, 'utf8') : '';
    out({ task_id: args[0], lessons: lessons.relevant(path.join(ctx.root, '.sir', 'lessons.md'), text, { limit: 20 }) });
  });
  cmd('lessons add', 'Append an approved lesson: --json {"area": "src/x/**"|"general", "lesson": "...", "source": "ID"}', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const inp = readInput(flags) || {};
    if (!inp.lesson || inp.lesson.length < 10) throw new Error('lesson text (>=10 chars) required');
    const area = inp.area || 'general';
    const line = `${today()}: ${inp.lesson.replace(/\s+/g, ' ').trim()}${inp.source ? ` (source: ${inp.source})` : ''}`;
    lessons.append(path.join(ctx.root, '.sir', 'lessons.md'), area, line);
    out({ ok: true, area, lesson: line });
  });
};
