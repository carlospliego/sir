'use strict';
// Shell command parser for the policy gate. Splits a command line into simple-command segments
// and extracts what the gate needs: words, redirections, command substitutions, heredocs.
// It is a classifier aid, not a shell: anything it cannot follow is reported as `opaque`.

const SEPARATORS = ['&&', '||', '|&', ';;', ';', '|', '&', '\n', '(', ')', '{', '}'];

function parse(input) {
  const src = String(input || '');
  const segments = [];
  let parens = 0; // subshells open where the next segment starts
  let seg = newSeg('start');
  let word = null; // { text, quoted }
  let i = 0;
  const pendingHeredocs = [];
  let zshGroups = 0; // zsh groups opened by a `{` with no blank after it

  function newSeg(sep) { return { words: [], redirects: [], subs: [], heredocs: [], sep, opaque: [], parens, parensLow: parens }; }
  function startWord() { if (!word) word = { text: '', quoted: false, params: [] }; }
  // A $NAME (or, in double quotes, ${NAME}) the shell expands here: where it sits in the word's text.
  // A `$` that is quoted, escaped or part of another expansion gets no entry, so it never resolves.
  function param(j, braced) {
    const m = (braced ? /^\$\{([A-Za-z_][A-Za-z0-9_]*)\}/ : /^\$([A-Za-z_][A-Za-z0-9_]*)/).exec(src.slice(j));
    if (!m) return 0;
    startWord();
    word.params.push({ name: m[1], at: word.text.length, len: m[0].length });
    word.text += m[0];
    return m[0].length;
  }
  function endWord() {
    if (!word) return;
    const w = word;
    word = null;
    const r = seg._redir;
    if (r) {
      seg._redir = null;
      if (r.op.startsWith('<<') && r.op !== '<<<') {
        const delim = w.text;
        const h = { delim, strip: r.op === '<<-', body: '', quotedDelim: w.quoted, subs: seg.subs };
        seg.heredocs.push(h);
        pendingHeredocs.push(h);
      } else seg.redirects.push({ op: r.op, fd: r.fd, target: w.text, quoted: w.quoted, params: w.params });
      return;
    }
    seg.words.push(w);
  }
  function endSeg(sep) {
    endWord();
    if (seg._redir) { seg.opaque.push(`dangling redirection ${seg._redir.op}`); seg._redir = null; }
    const pushed = !!(seg.words.length || seg.redirects.length || seg.heredocs.length || seg.subs.length);
    if (pushed) segments.push(seg);
    // A line break after && || | |& or & continues that list: the next command keeps the operator.
    else if (sep === '\n' && ['&&', '||', '|', '|&', '&'].includes(seg.sep)) return;
    const low = seg.parensLow;
    seg = newSeg(sep);
    // The fewest subshells open since the last segment: `(a); (b)` leaves one and enters another.
    if (!pushed) seg.parensLow = Math.min(low, seg.parensLow);
  }

  // Read balanced $( ... ) starting after "$(" ; returns [inner, nextIndex].
  function readParen(j) {
    let depth = 1;
    const start = j;
    let q = null;
    while (j < src.length) {
      const c = src[j];
      if (q) {
        if (q === '"' && c === '\\') { j += 2; continue; }
        if (c === q) q = null;
        j++;
        continue;
      }
      if (c === '\\') { j += 2; continue; }
      if (c === "'" || c === '"') { q = c; j++; continue; }
      if (c === '(') depth++;
      else if (c === ')') { depth--; if (depth === 0) return [src.slice(start, j), j + 1]; }
      j++;
    }
    return [src.slice(start), src.length + 1];
  }

  // The end of an unquoted ${…} whose body starts at j, read as bash reads it: only `${` nests, so `${X:-{}` ends
  // at its first `}`. Command substitutions inside it run, so they are recorded. -1 when it never closes.
  function scanParam(j) {
    let depth = 1;
    while (j < src.length) {
      const c = src[j];
      if (c === '\\') { j += 2; continue; }
      if (c === "'") { const e = src.indexOf("'", j + 1); if (e < 0) return -1; j = e + 1; continue; }
      if (c === '`') { const e = src.indexOf('`', j + 1); seg.subs.push(src.slice(j + 1, e < 0 ? src.length : e)); if (e < 0) return -1; j = e + 1; continue; }
      if (c === '$' && src[j + 1] === '(') { const [inner, n] = readParen(j + 2); seg.subs.push(inner); j = n; continue; }
      if (c === '"') {
        j++;
        while (j < src.length && src[j] !== '"') {
          if (src[j] === '\\') { j += 2; continue; }
          if (src[j] === '`') { const e = src.indexOf('`', j + 1); seg.subs.push(src.slice(j + 1, e < 0 ? src.length : e)); j = e < 0 ? src.length : e + 1; continue; }
          if (src[j] === '$' && src[j + 1] === '(') { const [inner, n] = readParen(j + 2); seg.subs.push(inner); j = n; continue; }
          j++;
        }
        if (j >= src.length) return -1;
        j++;
        continue;
      }
      if (c === '$' && src[j + 1] === '{') { depth++; j += 2; continue; }
      if (c === '}' && --depth === 0) return j + 1;
      j++;
    }
    return -1;
  }

  function consumeHeredocs() {
    // Called right after a newline: bodies follow in order of declaration.
    while (pendingHeredocs.length) {
      const h = pendingHeredocs.shift();
      const lines = [];
      while (i < src.length) {
        const nl = src.indexOf('\n', i);
        const line = nl < 0 ? src.slice(i) : src.slice(i, nl);
        i = nl < 0 ? src.length : nl + 1;
        const cmp = h.strip ? line.replace(/^\t+/, '') : line;
        if (cmp === h.delim) { h.terminated = true; break; }
        lines.push(line);
      }
      h.body = lines.join('\n');
      if (!h.terminated) h.unterminated = true;
      // An unquoted delimiter means the shell expands $(...) and `...` inside the body.
      if (!h.quotedDelim) {
        for (let j = 0; j < h.body.length; j++) {
          if (h.body[j] === '$' && h.body[j + 1] === '(' && h.body[j + 2] !== '(') {
            let depth = 1;
            let k = j + 2;
            while (k < h.body.length && depth) { if (h.body[k] === '(') depth++; else if (h.body[k] === ')') depth--; k++; }
            h.subs.push(h.body.slice(j + 2, k - 1));
            j = k - 1;
          } else if (h.body[j] === '`') {
            const end = h.body.indexOf('`', j + 1);
            if (end < 0) break;
            h.subs.push(h.body.slice(j + 1, end));
            j = end;
          }
        }
      }
      delete h.subs;
    }
  }

  while (i < src.length) {
    const c = src[i];
    // Line continuation
    if (c === '\\' && src[i + 1] === '\n') { i += 2; continue; }
    if (c === '\\') { startWord(); word.text += src[i + 1] || ''; i += 2; continue; }
    if (c === "'") {
      startWord(); word.quoted = true;
      const end = src.indexOf("'", i + 1);
      if (end < 0) { seg.opaque.push('unterminated single quote'); word.text += src.slice(i + 1); i = src.length; continue; }
      word.text += src.slice(i + 1, end);
      i = end + 1;
      continue;
    }
    if (c === '"') {
      startWord(); word.quoted = true;
      i++;
      let closed = false;
      while (i < src.length) {
        const d = src[i];
        if (d === '\\' && i + 1 < src.length && '"\\$`\n'.includes(src[i + 1])) { if (src[i + 1] !== '\n') word.text += src[i + 1]; i += 2; continue; }
        if (d === '"') { i++; closed = true; break; }
        if (d === '$') { const n = param(i, src[i + 1] === '{'); if (n) { i += n; continue; } }
        if (d === '$' && src[i + 1] === '(' && src[i + 2] !== '(') { const [inner, n] = readParen(i + 2); seg.subs.push(inner); word.text += '$(…)'; i = n; continue; }
        if (d === '`') { const end = src.indexOf('`', i + 1); seg.subs.push(src.slice(i + 1, end < 0 ? src.length : end)); word.text += '$(…)'; i = end < 0 ? src.length : end + 1; continue; }
        word.text += d;
        i++;
      }
      if (!closed) seg.opaque.push('unterminated double quote');
      continue;
    }
    // ANSI-C quoting: $'\x72m' is the word rm.
    if (c === '$' && src[i + 1] === "'") {
      startWord(); word.quoted = true;
      const [text, n, ok] = ansiC(src, i + 2);
      if (!ok) seg.opaque.push('unterminated single quote');
      word.text += text;
      i = n;
      continue;
    }
    // Locale quoting: $"rm" is "rm".
    if (c === '$' && src[i + 1] === '"') { i++; continue; }
    // ${NAME} outside quotes is $NAME; any other ${…} is an expansion kept whole, so it never resolves.
    if (c === '$' && src[i + 1] === '{') {
      const n = param(i, true);
      if (n) { i += n; continue; }
      const end = scanParam(i + 2);
      startWord(); word.expands = true;
      // Unclosed: keep `${` as text and read on, so nothing after it is hidden.
      if (end < 0) { word.text += '${'; i += 2; continue; }
      word.text += src.slice(i, end);
      i = end;
      continue;
    }
    if (c === '$' && src[i + 1] === '(' && src[i + 2] === '(') {
      const [inner, n] = readParen(i + 3);
      // Arithmetic expands the command substitutions inside it first: `$(( $(rm -rf x) ))` runs rm.
      for (let k = 0; k < inner.length; k++) {
        if (inner[k] === '`') { const e = inner.indexOf('`', k + 1); seg.subs.push(inner.slice(k + 1, e < 0 ? inner.length : e)); k = e < 0 ? inner.length : e; } else if (inner[k] === '$' && inner[k + 1] === '(') {
          let d = 1;
          let m = k + 2;
          while (m < inner.length && d) { if (inner[m] === '(') d++; else if (inner[m] === ')') d--; m++; }
          seg.subs.push(inner.slice(k + 2, d ? m : m - 1));
          k = m - 1;
        }
      }
      startWord(); word.text += '$((…))';
      i = n + 1;
      continue;
    }
    if (c === '$' && src[i + 1] === '(') {
      const [inner, n] = readParen(i + 2);
      seg.subs.push(inner); startWord(); word.text += '$(…)';
      i = n;
      continue;
    }
    if ((c === '<' || c === '>') && src[i + 1] === '(') {
      const [inner, n] = readParen(i + 2);
      seg.subs.push(inner); startWord(); word.text += '<(…)';
      i = n;
      continue;
    }
    if (c === '`') {
      const end = src.indexOf('`', i + 1);
      seg.subs.push(src.slice(i + 1, end < 0 ? src.length : end));
      startWord(); word.text += '$(…)';
      i = end < 0 ? src.length : end + 1;
      continue;
    }
    if (c === '#' && !word) {
      const nl = src.indexOf('\n', i);
      i = nl < 0 ? src.length : nl;
      continue;
    }
    // Redirections: [n]> [n]>> &> &>> >| < << <<- <<< >&n n>&m
    const redir = /^(\d*)(&>>|&>|>>|>\||>&|<<<|<<-|<<|<&|>|<)(\d+|-)?/.exec(src.slice(i));
    if (redir && (!word || /^\d+$/.test(word.text) && !word.quoted)) {
      let fd = redir[1];
      if (word && /^\d+$/.test(word.text)) { fd = word.text; word = null; }
      const op = redir[2];
      i += redir[0].length;
      if ((op === '>&' || op === '<&') && redir[3]) { seg.redirects.push({ op, fd, target: `&${redir[3]}`, dup: true }); continue; }
      endWord();
      seg._redir = { op, fd };
      continue;
    }
    if (c === ' ' || c === '\t') { endWord(); i++; continue; }
    if (c === '$') { const n = param(i, false); if (n) { i += n; continue; } }
    // `{` and `}` are reserved words only when they stand alone: `{rm,-rf,x}` and `a}` are words.
    // But zsh runs `{rm -rf x}` as a group: a `{` that opens a word which brace expansion leaves unchanged opens a
    // group, and while one is open a `}` that ends a word closes it.
    const ends = /^[\s;&|)<>]?$/.test(src.slice(i + 1, i + 2));
    let sep = SEPARATORS.find((s) => src.startsWith(s, i) && (s !== '{' && s !== '}' || (!word && (s === '{' ? /^\s?$/ : /^[\s;&|)<>]?$/).test(src.slice(i + 1, i + 2)))));
    if (!sep && c === '{' && !word) {
      const run = /^[^\s;&|()<>]*/.exec(src.slice(i))[0];
      const out = braceExpand(run);
      if (out && out.length === 1 && out[0] === run) { sep = '{'; zshGroups++; }
    }
    if (!sep && c === '}' && word && zshGroups > 0 && ends) sep = '}';
    if (sep === '}' && zshGroups > 0) zshGroups--;
    if (sep) {
      if (sep === '(') parens++;
      else if (sep === ')') parens = Math.max(0, parens - 1);
      endSeg(sep);
      seg.parens = parens;
      seg.parensLow = Math.min(seg.parensLow, parens);
      i += sep.length;
      if (sep === '\n') consumeHeredocs();
      continue;
    }
    startWord();
    if (c === '*' || c === '?' || c === '[') word.glob = true;
    if (c === '{') word.brace = true;
    word.text += c;
    i++;
  }
  endSeg('end');
  if (pendingHeredocs.length) {
    for (const h of pendingHeredocs) h.unterminated = true;
  }
  return segments.map((s, idx) => finish(s, idx, segments));
}

// Reserved words that may open a command: what follows them is the command (`then rm -rf x`, `while git push`).
const LEADING_KEYWORDS = new Set(['if', 'then', 'else', 'elif', 'while', 'until', 'do', '!']);
// zsh's precommand modifiers `nocorrect` and `-` run the command after them, like `command` and `exec`.
const WRAPPERS = new Set(['sudo', 'doas', 'command', 'builtin', 'exec', 'nohup', 'time', 'nice', 'ionice', 'env', 'stdbuf', 'caffeinate', 'nocorrect', '-']);

// Strip leading VAR=val assignments and wrapper commands; expose argv.
function finish(s, idx, all) {
  // Brace expansion is textual and certain, so it is done here: `{rm,-rf,/x}` is `rm -rf /x`.
  s.words = s.words.flatMap((w) => {
    if (!w.brace) return [w];
    const out = braceExpand(w.text);
    if (out == null) { s.opaque.push('brace expansion too large'); return [w]; }
    if (out.length === 1 && out[0] === w.text) return [w];
    return out.map((text) => ({ text, quoted: w.quoted, params: [], glob: w.glob, expands: w.expands || text.includes('$') }));
  });
  const words = s.words.map((w) => w.text);
  const assignments = [];
  const assignParams = [];
  const keywords = [];
  let k = 0;
  while (k < words.length && LEADING_KEYWORDS.has(words[k]) && !s.words[k].quoted) keywords.push(words[k++]);
  while (k < words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[k])) { assignParams.push(s.words[k].params); assignments.push(words[k++]); }
  const wrappers = [];
  while (k < words.length && WRAPPERS.has(words[k])) {
    const w = words[k++];
    wrappers.push(w);
    // skip wrapper options (e.g. sudo -u root, env -i, nice -n 5, timeout 30)
    while (k < words.length && words[k].startsWith('-')) {
      const opt = words[k++];
      if (['-u', '-g', '-n', '-C', '-p'].includes(opt) && k < words.length) k++;
    }
    if (w === 'env') while (k < words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[k])) { assignParams.push(s.words[k].params); assignments.push(words[k++]); }
  }
  if (words[k] === 'timeout' || words[k] === 'gtimeout') {
    wrappers.push(words[k++]);
    while (k < words.length && words[k].startsWith('-')) k++;
    if (k < words.length && /^\d/.test(words[k])) k++;
  }
  const argv = words.slice(k);
  // zsh expands an unquoted `=name` command word to that command's path: `=rm` runs rm.
  if (argv[0] && /^=[A-Za-z0-9_.+-]+$/.test(argv[0]) && !s.words[k].quoted) argv[0] = argv[0].slice(1);
  const prev = idx > 0 ? s.sep : null;
  return {
    argv,
    cmd: argv[0] ? argv[0].split('/').pop() : null,
    text: argv.join(' '),
    raw: words.join(' '),
    assignments,
    assignParams,
    keywords,
    argvParams: s.words.slice(k).map((w) => w.params),
    wrappers,
    redirects: s.redirects,
    subs: s.subs,
    heredocs: s.heredocs,
    opaque: s.opaque,
    pipedFrom: prev === '|' || prev === '|&',
    sepBefore: s.sep,
    // How many subshells this segment runs inside.
    parens: s.parens || 0,
    parensLow: Math.min(s.parensLow == null ? s.parens || 0 : s.parensLow, s.parens || 0),
    quotedCommand: s.words[k] ? s.words[k].quoted : false,
    // The command word is not a plain literal: an expansion, a substitution or a glob decides what runs.
    cmdUnknown: !!s.words[k] && unknownWord(s.words[k]),
  };
}

// A command word whose text the shell rewrites before it runs. `[` is the test builtin, not a glob.
function unknownWord(w) {
  if (/[$`]|<\(…\)/.test(w.text) || w.expands) return true;
  return !!w.glob && w.text !== '[' && w.text !== '[[';
}

// The text of $'…' from j (just after "$'"), with bash's escapes decoded: [text, nextIndex, terminated].
const ANSI_C = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };
function ansiC(src, j) {
  let out = '';
  while (j < src.length) {
    const c = src[j];
    if (c === "'") return [out, j + 1, true];
    if (c !== '\\') { out += c; j++; continue; }
    const d = src[j + 1];
    const rest = src.slice(j + 2);
    let m;
    if (d in ANSI_C) { out += ANSI_C[d]; j += 2; } else if ((m = /^[0-7]{1,3}/.exec(src.slice(j + 1)))) {
      out += String.fromCharCode(parseInt(m[0], 8) & 255); j += 1 + m[0].length;
    } else if (d === 'x' && (m = /^[0-9a-fA-F]{1,2}/.exec(rest))) {
      out += String.fromCharCode(parseInt(m[0], 16)); j += 2 + m[0].length;
    } else if ((d === 'u' || d === 'U') && (m = (d === 'u' ? /^[0-9a-fA-F]{1,4}/ : /^[0-9a-fA-F]{1,8}/).exec(rest))) {
      out += String.fromCodePoint(Math.min(parseInt(m[0], 16), 0x10ffff)); j += 2 + m[0].length;
    } else if (d === 'c' && j + 2 < src.length) {
      out += String.fromCharCode(src.charCodeAt(j + 2) & 31); j += 3;
    } else { out += c + (d || ''); j += 2; }
  }
  return [out, src.length, false];
}

// Bash brace expansion of one word: every word it yields, or null past 256 words. `${` opens no brace.
function braceExpand(text, budget = { n: 0 }) {
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '{' || text[i - 1] === '$') continue;
    let depth = 0;
    const commas = [];
    let end = -1;
    for (let j = i; j < text.length; j++) {
      if (text[j] === '{' && text[j - 1] !== '$') depth++;
      else if (text[j] === '}') { if (--depth === 0) { end = j; break; } } else if (text[j] === ',' && depth === 1) commas.push(j);
    }
    if (end < 0) return [text];
    let parts = null;
    if (commas.length) parts = [i, ...commas].map((p, k) => text.slice(p + 1, k < commas.length ? commas[k] : end));
    else {
      const m = /^(-?\d+|[A-Za-z])\.\.(-?\d+|[A-Za-z])(?:\.\.(-?\d+))?$/.exec(text.slice(i + 1, end));
      if (m && /\d/.test(m[1]) === /\d/.test(m[2])) {
        const num = /\d/.test(m[1]);
        const a = num ? parseInt(m[1], 10) : m[1].charCodeAt(0);
        const b = num ? parseInt(m[2], 10) : m[2].charCodeAt(0);
        const step = Math.abs(parseInt(m[3] || '1', 10)) || 1;
        if (Math.abs(b - a) / step > 256) return null;
        parts = [];
        for (let v = a; a <= b ? v <= b : v >= b; v += a <= b ? step : -step) parts.push(num ? String(v) : String.fromCharCode(v));
      }
    }
    if (!parts) continue;
    const out = [];
    for (const p of parts) {
      const sub = braceExpand(text.slice(0, i) + p + text.slice(end + 1), budget);
      if (sub == null) return null;
      out.push(...sub);
      if ((budget.n += sub.length) > 256) return null;
    }
    return out;
  }
  return [text];
}

module.exports = { parse, WRAPPERS, LEADING_KEYWORDS };
