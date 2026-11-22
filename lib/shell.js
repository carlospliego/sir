'use strict';
// Shell command parser for the policy gate. Splits a command line into simple-command segments
// and extracts what the gate needs: words, redirections, command substitutions, heredocs.
// It is a classifier aid, not a shell: anything it cannot follow is reported as `opaque`.

const SEPARATORS = ['&&', '||', '|&', ';;', ';', '|', '&', '\n', '(', ')', '{', '}'];

function parse(input) {
  const src = String(input || '');
  const segments = [];
  let parens = 0; // subshells open where the next segment starts
  let braces = 0; // { } groups open where the next segment starts
  let seg = newSeg('start');
  let word = null; // { text, quoted }
  let i = 0;
  const pendingHeredocs = [];
  let zshGroups = 0; // zsh groups opened by a `{` with no blank after it
  let compound = false; // a group, a subshell or a case pattern: errexit may not apply inside (lib/policy.js)

  function newSeg(sep) { return { words: [], redirects: [], subs: [], heredocs: [], sep, opaque: [], parens, parensLow: parens, braces }; }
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
      } else seg.redirects.push({ op: r.op, fd: r.fd, target: w.text, quoted: w.quoted, params: w.params, litLead: !!w.litLead });
      return;
    }
    seg.words.push(w);
  }
  function endSeg(sep, bracesBefore = braces) {
    endWord();
    if (seg._redir) { seg.opaque.push(`dangling redirection ${seg._redir.op}`); seg._redir = null; }
    const pushed = !!(seg.words.length || seg.redirects.length || seg.heredocs.length || seg.subs.length);
    if (pushed) segments.push(seg);
    // A line break after && || | |& or & continues that list: the next command keeps the operator.
    else if (sep === '\n' && ['&&', '||', '|', '|&', '&'].includes(seg.sep)) return;
    const low = seg.parensLow;
    const prev = seg;
    seg = newSeg(sep);
    // The fewest subshells open since the last segment: `(a); (b)` leaves one and enters another.
    if (!pushed) seg.parensLow = Math.min(low, seg.parensLow);
    // A group's or subshell's first segment keeps the operator it follows (`cd d && { …; }`; `)` after a function's
    // name), and a group the depth outside it.
    if (!pushed && (sep === '{' || sep === '(')) {
      seg.openedAfter = prev.sep === sep ? prev.openedAfter : prev.sep;
      if (sep === '{') seg.groupBase = prev.sep === '{' ? prev.groupBase : bracesBefore;
    }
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
    // litLead: the word starts with a `$` the shell does not expand (`\$X`, `'$X'`, `"\$X"`, `$'$X'`): text, not a variable.
    if (c === '\\') { startWord(); if (!word.text && src[i + 1] === '$') word.litLead = true; word.text += src[i + 1] || ''; i += 2; continue; }
    if (c === "'") {
      startWord(); word.quoted = true;
      const end = src.indexOf("'", i + 1);
      if (!word.text && src[i + 1] === '$') word.litLead = true;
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
        if (d === '\\' && i + 1 < src.length && '"\\$`\n'.includes(src[i + 1])) { if (!word.text && src[i + 1] === '$') word.litLead = true; if (src[i + 1] !== '\n') word.text += src[i + 1]; i += 2; continue; }
        if (d === '"') { i++; closed = true; break; }
        if (d === '$') { const n = param(i, src[i + 1] === '{'); if (n) { i += n; continue; } }
        // "$@", "$1", "${a[@]}", "${X:-y}": an expansion that never resolves.
        if (d === '$' && SPECIAL.test(src[i + 1] || '')) { startWord(); (word.specials = word.specials || []).push(src[i + 1]); word.text += src.slice(i, i + 2); i += 2; continue; }
        if (d === '$' && src[i + 1] === '{') {
          const end = scanParam(i + 2);
          if (end > 0) { word.expands = true; word.text += src.slice(i, end); i = end; continue; }
        }
        if (d === '$' && src[i + 1] === '(' && src[i + 2] !== '(') { const [inner, n] = readParen(i + 2); seg.subs.push(inner); word.text += '$(…)'; i = n; continue; }
        if (d === '`') { const end = src.indexOf('`', i + 1); seg.subs.push(src.slice(i + 1, end < 0 ? src.length : end)); word.text += '$(…)'; i = end < 0 ? src.length : end + 1; continue; }
        if (d === '$') word.hot = true;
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
      if (!word.text && text.startsWith('$')) word.litLead = true;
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
      startWord(); word.hot = true; word.text += '$((…))';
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
    if (c === '$' && SPECIAL.test(src[i + 1] || '')) { startWord(); (word.specials = word.specials || []).push(src[i + 1]); word.text += src.slice(i, i + 2); i += 2; continue; }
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
      if (['(', ')', '{', '}'].includes(sep)) compound = true;
      if (sep === '(') parens++;
      else if (sep === ')') parens = Math.max(0, parens - 1);
      const bracesBefore = braces;
      if (sep === '{') braces++;
      else if (sep === '}') braces = Math.max(0, braces - 1);
      endSeg(sep, bracesBefore);
      seg.parens = parens;
      seg.braces = braces;
      seg.parensLow = Math.min(seg.parensLow, parens);
      i += sep.length;
      if (sep === '\n') consumeHeredocs();
      continue;
    }
    startWord();
    if (c === '*' || c === '?' || c === '[') word.glob = true;
    if (c === '{') word.brace = true;
    if (c === '$') word.hot = true;
    word.text += c;
    i++;
  }
  endSeg('end');
  if (pendingHeredocs.length) {
    for (const h of pendingHeredocs) h.unterminated = true;
  }
  return segments.map((s, idx) => Object.assign(finish(s, idx, segments), { compound }));
}

// Special parameters: positional ($1, $@, $*), $#, $?, $$, $!, $-, $0.
const SPECIAL = /^[@*#?$!0-9-]$/;

// Reserved words that may open a command: what follows them is the command (`then rm -rf x`, `while git push`).
const LEADING_KEYWORDS = new Set(['if', 'then', 'else', 'elif', 'while', 'until', 'do', '!']);
// zsh's precommand modifiers `nocorrect` and `-` run the command after them, like `command` and `exec`.
const WRAPPERS = new Set(['sudo', 'doas', 'command', 'builtin', 'exec', 'nohup', 'time', 'nice', 'ionice', 'env', 'stdbuf', 'caffeinate', 'nocorrect', '-', 'noglob', 'coproc']);

const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*=/;
// Wrapper options (BSD and GNU): `value` takes the next word (or an attached one: -uroot, --user=root), `flag`
// takes none. `chdir` runs the command in its value, `split` splits its value into the command (env -S), and
// `count` skips one more word before the command (timeout 5, repeat 3).
const WRAPPER_OPTS = {
  sudo: { value: /^(-[ughpCDrtUTR]|--(user|group|host|prompt|close-from|chdir|role|type|other-user|command-timeout|chroot))$/, flag: /^(-[AbEHiKklnPSsVv]+|--(askpass|background|preserve-env|set-home|login|remove-timestamp|reset-timestamp|list|non-interactive|preserve-groups|stdin|shell|version|validate))$/, chdir: /^(-D|--chdir)$/ },
  doas: { value: /^-[uC]$/, flag: /^-[ns]+$/ },
  env: { value: /^(-[uCSP]|--(unset|chdir|split-string))$/, flag: /^(-[i0v]+|--(ignore-environment|null|debug))$/, chdir: /^(-C|--chdir)$/, split: /^(-S|--split-string)$/ },
  nice: { value: /^(-n|--adjustment)$/, flag: /^-\d+$/ },
  ionice: { value: /^(-[cnpPu]|--(class|classdata|pid|pgid|uid))$/, flag: /^(-t|--ignore)$/ },
  stdbuf: { value: /^(-[ioe]|--(input|output|error))$/ },
  exec: { value: /^-a$/, flag: /^-[cl]+$/ },
  time: { value: /^(-[of]|--(output|format))$/, flag: /^(-[pvaq]+|--(portability|verbose|append|quiet))$/ },
  caffeinate: { value: /^-[tw]$/, flag: /^-[dimsu]+$/ },
  command: { flag: /^-[pvV]+$/ },
  timeout: { value: /^(-[sk]|--(signal|kill-after))$/, flag: /^(-v|--(foreground|preserve-status|verbose))$/, count: true },
  repeat: { count: true },
};
WRAPPER_OPTS.gtimeout = WRAPPER_OPTS.timeout;

// Every reading of the wrappers from words[k]: { words, k, wrappers, chdir }. The first is the likeliest; there are
// more when an option the parser does not know may take the next word as its value. At most 8.
function wrapperReadings(words, k) {
  const out = [];
  // `resume` continues inside the option loop of the wrapper already read (a fork after one of its options).
  const walk = (W, j, wrappers, chdir, forks, resume = null) => {
    for (;;) {
      if (out.length >= 8) return;
      let w;
      let t;
      if (resume) { w = resume; t = WRAPPER_OPTS[w] || {}; resume = null; } else {
        w = W[j] && W[j].text;
        if (w == null || !(WRAPPERS.has(w) || w in WRAPPER_OPTS)) break;
        t = WRAPPER_OPTS[w] || {};
        wrappers = [...wrappers, w];
        j++;
      }
      while (j < W.length && W[j].text.startsWith('-') && W[j].text !== '-' || (w === 'env' && j < W.length && ASSIGN.test(W[j].text))) {
        const o = W[j].text;
        if (!o.startsWith('-')) { j++; continue; } // env's NAME=value
        if (o === '--') { j++; break; }
        const eq = o.indexOf('=');
        const long = o.startsWith('--') && eq > 0 ? o.slice(0, eq) : null;
        const attached = !long && !o.startsWith('--') && o.length > 2 && t.value && t.value.test(o.slice(0, 2)) ? o.slice(0, 2) : null;
        const name = long || attached || o;
        const value = long ? o.slice(eq + 1) : attached ? o.slice(2) : null;
        if (t.value && t.value.test(name)) {
          const v = value != null ? value : W[j + 1] ? W[j + 1].text : '';
          const vWord = value != null ? { ...W[j], text: value } : W[j + 1];
          const next = Math.min(W.length, j + (value != null ? 1 : 2));
          if (t.chdir && t.chdir.test(name)) chdir = v;
          if (t.split && t.split.test(name)) {
            // env -S 'a b' is env a b: the split words are read as env's own arguments again.
            const split = v.split(/[ \t]+/).filter(Boolean).map((text) => ({ text, quoted: true, params: [], expands: vWord ? vWord.expands || /[$`]/.test(text) : false }));
            W = [...W.slice(0, j), ...split, ...W.slice(next)];
            continue;
          }
          // The table may be wrong for this build of the wrapper: the reading where it takes no value is judged too.
          if (value == null && forks < 3) walk(W, j + 1, wrappers, chdir, forks + 1, w);
          j = next;
        } else if ((t.flag && t.flag.test(name)) || (long && t.value)) j++;
        else {
          // Unknown: it may take the next word as its value, or not; either way this wrapper's options go on.
          if (forks < 3 && j + 1 < W.length) walk(W, j + 2, wrappers, chdir, forks + 1, w);
          j++;
        }
      }
      // timeout 5, repeat 3: a count or a duration (an expansion may be one).
      if (t.count && j < W.length && /^[0-9.$]/.test(W[j].text)) j++;
    }
    out.unshift({ words: W, k: Math.min(j, W.length), wrappers, chdir });
  };
  walk(words, k, [], null, 0);
  // Each walk adds its reading after the forks it started, at the front: the reading with no forks ends up first.
  return out;
}

// Whether a word still holds an expansion the shell does at run time: a `$NAME`, `$1`/`$@`, `${…}`, `$(…)` or a
// backquote. A `$` inside single quotes is text. `hot`: some other `$` the shell sees unquoted or in double quotes
// (`$[…]`, `$((…))`, a lone `$`), so its text may be an expansion the parser does not follow.
function live(w) {
  return { params: [...w.params.map((p) => p.name), ...(w.specials || [])], expands: !!w.expands, sub: /\$\(…\)|<\(…\)/.test(w.text), quoted: !!w.quoted, hot: !!w.hot, litLead: !!w.litLead };
}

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
  let W = s.words;
  const assignments = [];
  const assignParams = [];
  const keywords = [];
  let k = 0;
  while (k < W.length && LEADING_KEYWORDS.has(W[k].text) && !W[k].quoted) keywords.push(W[k++].text);
  while (k < W.length && ASSIGN.test(W[k].text)) { assignParams.push(W[k].params); assignments.push(W[k++].text); }
  const lead = k;
  const readings = wrapperReadings(W, k);
  const first = readings[0];
  W = first.words;
  k = first.k;
  // env's own assignments (`env D=x cmd`) give D to the command only.
  for (let j = lead; j < k; j++) if (ASSIGN.test(W[j].text) && first.wrappers.includes('env')) { assignParams.push(W[j].params); assignments.push(W[j].text); }
  const words = W.map((w) => w.text);
  const wrappers = first.wrappers;
  const argvOf = (r) => {
    const a = r.words.slice(r.k).map((w) => w.text);
    // zsh expands an unquoted `=name` command word to that command's path: `=rm` runs rm.
    if (a[0] && /^=[A-Za-z0-9_.+-]+$/.test(a[0]) && !r.words[r.k].quoted) a[0] = a[0].slice(1);
    return a;
  };
  const argv = argvOf(first);
  // Other readings of wrapper options the parser cannot be sure of (`sudo -X d rm -rf /x`): each is judged too.
  const altReadings = readings.slice(1).map((r) => ({ argv: argvOf(r), argvParams: r.words.slice(r.k).map((w) => w.params), argvLive: r.words.slice(r.k).map(live), wrappers: r.wrappers, chdir: r.chdir, cmdUnknown: !!r.words[r.k] && unknownWord(r.words[r.k]) })).filter((r) => r.argv.length);
  const prev = idx > 0 ? s.sep : null;
  return {
    argv,
    cmd: argv[0] ? argv[0].split('/').pop() : null,
    text: argv.join(' '),
    raw: words.join(' '),
    assignments,
    assignParams,
    keywords,
    argvParams: W.slice(k).map((w) => w.params),
    // Per argument word: whether an expansion in it is still live (G27).
    argvLive: W.slice(k).map(live),
    wrappers,
    // The directory a wrapper runs the command in (`env -C d`, `sudo -D d`), or null.
    chdir: first.chdir,
    altReadings,
    redirects: s.redirects,
    subs: s.subs,
    heredocs: s.heredocs,
    opaque: s.opaque,
    pipedFrom: prev === '|' || prev === '|&',
    sepBefore: s.sep,
    // How many subshells this segment runs inside.
    parens: s.parens || 0,
    parensLow: Math.min(s.parensLow == null ? s.parens || 0 : s.parensLow, s.parens || 0),
    // How many { } groups it runs inside; for a group's first segment, the operator before the group (`&&`, `;`, …)
    // and the depth the group opens from.
    braces: s.braces || 0,
    openedAfter: s.openedAfter || null,
    groupBase: s.groupBase == null ? null : s.groupBase,
    quotedCommand: W[k] ? W[k].quoted : false,
    // The command word is not a plain literal: an expansion, a substitution or a glob decides what runs.
    cmdUnknown: !!W[k] && unknownWord(W[k]),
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

module.exports = { parse, WRAPPERS, LEADING_KEYWORDS, NOLIVE: Object.freeze({ params: [], expands: false, sub: false, quoted: true }) };
