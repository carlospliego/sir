'use strict';
// Minimal YAML-subset parser/serializer (zero dependencies).
//
// Supported: block mappings, block sequences (including "- key: v" items),
// flow sequences/mappings ([a, b], {k: v}), single/double-quoted strings,
// plain scalars, numbers, booleans, null/~, and `#` comments.
// Not supported (throws): tabs for indentation, anchors/aliases, tags,
// block scalars (| and >), multi-document streams.

class YamlError extends Error {
  constructor(msg, line) {
    super(line ? `yaml line ${line}: ${msg}` : `yaml: ${msg}`);
    this.line = line;
  }
}

function stripComment(text) {
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (quote === '"' && c === '\\') { i++; continue; }
      if (c === quote) {
        if (quote === "'" && text[i + 1] === "'") { i++; continue; }
        quote = null;
      }
      continue;
    }
    const prev = i === 0 ? ' ' : text[i - 1];
    if ((c === '"' || c === "'") && /[\s:[{,\-]/.test(prev)) { quote = c; continue; }
    if (c === '#' && /\s/.test(prev)) return text.slice(0, i);
  }
  return text;
}

function prepare(src) {
  const out = [];
  src.split(/\r?\n/).forEach((raw, idx) => {
    const lineNo = idx + 1;
    if (/^\s*#/.test(raw) || raw.trim() === '') return;
    const lead = raw.match(/^[ \t]*/)[0];
    if (lead.includes('\t')) throw new YamlError('tabs are not allowed for indentation', lineNo);
    const text = stripComment(raw.slice(lead.length)).replace(/\s+$/, '');
    if (text === '') return;
    if (text === '---' || text === '...') return;
    out.push({ indent: lead.length, text, lineNo });
  });
  return out;
}

// Find the "key: value" separator outside quotes/brackets. Returns index of ':' or -1.
function findColon(text) {
  let quote = null;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (quote === '"' && c === '\\') { i++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if ((c === '"' || c === "'") && (i === 0)) { quote = c; continue; }
    if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') depth--;
    else if (c === ':' && depth === 0 && (i + 1 === text.length || text[i + 1] === ' ')) return i;
  }
  return -1;
}

function parseKey(raw, lineNo) {
  const k = raw.trim();
  if (k.startsWith('"') || k.startsWith("'")) {
    const v = parseScalar(k, lineNo);
    return String(v);
  }
  if (k === '') throw new YamlError('empty mapping key', lineNo);
  return k;
}

function unquoteDouble(s, lineNo) {
  let out = '';
  for (let i = 1; i < s.length - 1; i++) {
    const c = s[i];
    if (c === '\\') {
      const n = s[++i];
      const map = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', '/': '/', '0': '\0' };
      if (n in map) out += map[n];
      else if (n === 'u') { out += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16)); i += 4; }
      else throw new YamlError(`unknown escape \\${n}`, lineNo);
    } else out += c;
  }
  return out;
}

function parseScalar(text, lineNo) {
  const t = text.trim();
  if (t === '') return null;
  if (t[0] === '"') {
    if (t.length < 2 || t[t.length - 1] !== '"') throw new YamlError('unterminated double-quoted string', lineNo);
    return unquoteDouble(t, lineNo);
  }
  if (t[0] === "'") {
    if (t.length < 2 || t[t.length - 1] !== "'") throw new YamlError('unterminated single-quoted string', lineNo);
    return t.slice(1, -1).replace(/''/g, "'");
  }
  if (t[0] === '[' || t[0] === '{') {
    const p = new FlowParser(t, lineNo);
    const v = p.value();
    p.ws();
    if (p.i !== t.length) throw new YamlError(`unexpected trailing characters in flow value: ${t.slice(p.i)}`, lineNo);
    return v;
  }
  if (t[0] === '&' || t[0] === '*' || t[0] === '!') throw new YamlError('anchors, aliases and tags are not supported', lineNo);
  if (t === '|' || t === '>' || /^[|>][-+]?$/.test(t)) throw new YamlError('block scalars are not supported', lineNo);
  return plainValue(t);
}

function plainValue(t) {
  if (t === 'null' || t === '~' || t === 'Null' || t === 'NULL') return null;
  if (t === 'true' || t === 'True' || t === 'TRUE') return true;
  if (t === 'false' || t === 'False' || t === 'FALSE') return false;
  if (/^[-+]?\d+$/.test(t)) return parseInt(t, 10);
  if (/^[-+]?(\d+\.\d*|\.\d+|\d+)([eE][-+]?\d+)?$/.test(t)) return parseFloat(t);
  return t;
}

class FlowParser {
  constructor(s, lineNo) { this.s = s; this.i = 0; this.lineNo = lineNo; }
  ws() { while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++; }
  err(m) { return new YamlError(m, this.lineNo); }
  value() {
    this.ws();
    const c = this.s[this.i];
    if (c === '[') return this.seq();
    if (c === '{') return this.map();
    if (c === '"' || c === "'") return this.quoted();
    return plainValue(this.plain(/[,\]}]/));
  }
  quoted() {
    const q = this.s[this.i];
    const start = this.i++;
    while (this.i < this.s.length) {
      const c = this.s[this.i];
      if (q === '"' && c === '\\') { this.i += 2; continue; }
      if (c === q) {
        if (q === "'" && this.s[this.i + 1] === "'") { this.i += 2; continue; }
        this.i++;
        return parseScalar(this.s.slice(start, this.i), this.lineNo);
      }
      this.i++;
    }
    throw this.err('unterminated string in flow value');
  }
  plain(stop) {
    const start = this.i;
    while (this.i < this.s.length && !stop.test(this.s[this.i])) this.i++;
    return this.s.slice(start, this.i).trim();
  }
  seq() {
    this.i++;
    const out = [];
    this.ws();
    if (this.s[this.i] === ']') { this.i++; return out; }
    for (;;) {
      out.push(this.value());
      this.ws();
      const c = this.s[this.i++];
      if (c === ']') return out;
      if (c !== ',') throw this.err('expected , or ] in flow sequence');
    }
  }
  map() {
    this.i++;
    const out = {};
    this.ws();
    if (this.s[this.i] === '}') { this.i++; return out; }
    for (;;) {
      this.ws();
      let key;
      if (this.s[this.i] === '"' || this.s[this.i] === "'") key = String(this.quoted());
      else {
        const start = this.i;
        while (this.i < this.s.length) {
          const c = this.s[this.i];
          if (c === ':' && /[\s,}]/.test(this.s[this.i + 1] || ' ')) break;
          if (c === ',' || c === '}') break;
          this.i++;
        }
        key = this.s.slice(start, this.i).trim();
      }
      this.ws();
      let val = null;
      if (this.s[this.i] === ':') { this.i++; val = this.value(); }
      out[key] = val;
      this.ws();
      const c = this.s[this.i++];
      if (c === '}') return out;
      if (c !== ',') throw this.err('expected , or } in flow mapping');
    }
  }
}

function isSeqLine(text) { return text === '-' || text.startsWith('- '); }

function parseBlock(lines, i, indent) {
  if (isSeqLine(lines[i].text)) return parseSeq(lines, i, indent);
  return parseMap(lines, i, indent);
}

function parseSeq(lines, i, indent) {
  const out = [];
  while (i < lines.length && lines[i].indent === indent && isSeqLine(lines[i].text)) {
    const line = lines[i];
    const rest = line.text === '-' ? '' : line.text.slice(2).trimStart();
    if (rest === '') {
      if (i + 1 < lines.length && lines[i + 1].indent > indent) {
        const [v, n] = parseBlock(lines, i + 1, lines[i + 1].indent);
        out.push(v); i = n;
      } else { out.push(null); i++; }
      continue;
    }
    const colon = (rest[0] === '[' || rest[0] === '{') ? -1 : findColon(rest);
    if (colon >= 0) {
      // "- key: value" starts a mapping whose indent is the column of `key`.
      const childIndent = indent + (line.text.length - rest.length);
      const synthetic = lines.slice();
      synthetic[i] = { indent: childIndent, text: rest, lineNo: line.lineNo };
      const [v, n] = parseMap(synthetic, i, childIndent);
      out.push(v); i = n;
      continue;
    }
    out.push(parseScalar(rest, line.lineNo));
    i++;
  }
  if (i < lines.length && lines[i].indent > indent) {
    throw new YamlError('unexpected indentation', lines[i].lineNo);
  }
  return [out, i];
}

function parseMap(lines, i, indent) {
  const out = {};
  while (i < lines.length && lines[i].indent === indent) {
    const line = lines[i];
    if (isSeqLine(line.text)) break;
    const colon = findColon(line.text);
    if (colon < 0) throw new YamlError(`expected "key: value", got "${line.text}"`, line.lineNo);
    const key = parseKey(line.text.slice(0, colon), line.lineNo);
    if (Object.prototype.hasOwnProperty.call(out, key)) throw new YamlError(`duplicate key "${key}"`, line.lineNo);
    const rest = line.text.slice(colon + 1).trim();
    i++;
    if (rest !== '') { out[key] = parseScalar(rest, line.lineNo); continue; }
    if (i < lines.length && lines[i].indent > indent) {
      const [v, n] = parseBlock(lines, i, lines[i].indent);
      out[key] = v; i = n;
    } else if (i < lines.length && lines[i].indent === indent && isSeqLine(lines[i].text)) {
      const [v, n] = parseSeq(lines, i, indent);
      out[key] = v; i = n;
    } else out[key] = null;
  }
  if (i < lines.length && lines[i].indent > indent) {
    throw new YamlError('unexpected indentation', lines[i].lineNo);
  }
  return [out, i];
}

function parse(src) {
  const lines = prepare(String(src));
  if (lines.length === 0) return null;
  const base = lines[0].indent;
  const first = lines[0].text;
  if (!isSeqLine(first) && findColon(first) < 0) {
    if (lines.length > 1) throw new YamlError('unexpected content after top-level scalar', lines[1].lineNo);
    return parseScalar(first, lines[0].lineNo);
  }
  const [v, n] = parseBlock(lines, 0, base);
  if (n < lines.length) throw new YamlError('unexpected content', lines[n].lineNo);
  return v;
}

// ---- serializer ----------------------------------------------------------

function needsQuote(s) {
  if (s === '') return true;
  if (/^[\s]|[\s]$/.test(s)) return true;
  if (/^[-?:,[\]{}#&*!|>'"%@`]/.test(s)) return true;
  if (/: |\s#|:$/.test(s)) return true;
  if (plainValue(s) !== s) return true; // would parse as number/bool/null
  if (/[\n\t\r]/.test(s)) return true;
  return false;
}

function scalarOut(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean' || typeof v === 'number') return String(v);
  const s = String(v);
  return needsQuote(s) ? JSON.stringify(s) : s;
}

function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

function stringify(value, indent = 0) {
  const pad = ' '.repeat(indent);
  if (Array.isArray(value)) {
    if (value.length === 0) return pad + '[]\n';
    return value.map((item) => {
      if (isPlainObject(item) && Object.keys(item).length) {
        const body = stringify(item, indent + 2);
        return pad + '- ' + body.slice(indent + 2);
      }
      if (Array.isArray(item) && item.length) return pad + '-\n' + stringify(item, indent + 2);
      return pad + '- ' + inline(item) + '\n';
    }).join('');
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (keys.length === 0) return pad + '{}\n';
    return keys.map((k) => {
      const v = value[k];
      const key = needsQuote(k) ? JSON.stringify(k) : k;
      if ((isPlainObject(v) && Object.keys(v).length) || (Array.isArray(v) && v.length)) {
        return `${pad}${key}:\n` + stringify(v, indent + 2);
      }
      return `${pad}${key}: ${inline(v)}\n`;
    }).join('');
  }
  return pad + scalarOut(value) + '\n';
}

function inline(v) {
  if (Array.isArray(v)) return v.length ? '[' + v.map(inline).join(', ') + ']' : '[]';
  if (isPlainObject(v)) {
    const ks = Object.keys(v);
    return ks.length ? '{ ' + ks.map((k) => `${needsQuote(k) ? JSON.stringify(k) : k}: ${inline(v[k])}`).join(', ') + ' }' : '{}';
  }
  return scalarOut(v);
}

module.exports = { parse, stringify, YamlError };
