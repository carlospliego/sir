'use strict';
// sir policy engine: tool call -> actions -> rule matches -> side-effect class -> decision.
// Model suggests; policy checks; tool executes. The gate only ever answers none | ask | deny.
const fs = require('fs');
const os = require('os');
const path = require('path');
const yaml = require('./yaml');
const schema = require('./schema');
const shell = require('./shell');
const glob = require('./glob');
const testGuard = require('./test-guard');
const repo = require('./repo');

const PLUGIN_ROOT = path.join(__dirname, '..');
const DEFAULT_POLICY = path.join(PLUGIN_ROOT, 'policy', 'default-policy.yaml');
const SEVERITY = ['read', 'local-write', 'shared-write', 'outward', 'unparseable', 'protected', 'destructive'];
const DECISION_RANK = { none: 0, ask: 1, deny: 2 };
const rank = (c) => SEVERITY.indexOf(c);

// Agents that may write only inside these repo-relative prefixes.
// Where a writing agent may write (repo-relative). sir:implementer: inside one task worktree under
// .claude/worktrees/, never its sir state or work dir; plus OS temp scratch output (CONFINED_TEMP).
const CONFINED_AGENTS = { 'sir:fix-author': ['.sir/runs/fix/'], 'sir:implementer': ['.claude/worktrees/<task>/'] };
const CONFINED_TEMP = new Set(['sir:implementer']);
const WORKTREE_FILE_RE = /^\.claude\/worktrees\/[^/]+\/(.+)$/;
const WORKTREE_NAME_RE = /^\.claude\/worktrees\/([^/]+)\/./;
function inTaskWorktree(rel, workDir) {
  const m = WORKTREE_FILE_RE.exec(rel);
  if (!m) return false;
  const inner = m[1];
  return ![`.sir`, workDir, '.git', '.claude'].some((d) => inner === d || inner.startsWith(`${d}/`));
}
const READONLY_AGENTS = new Set(['sir:surveyor', 'sir:ac-verifier', 'sir:ac-refuter', 'sir:review-specialist', 'sir:review-validator']);
const READ_TOOLS = new Set(['Read', 'Grep', 'Glob', 'LS', 'WebFetch', 'WebSearch', 'Task', 'Agent', 'Skill', 'TodoWrite', 'TodoRead', 'ToolSearch', 'AskUserQuestion', 'ExitPlanMode', 'EnterPlanMode', 'TaskStop', 'ListMcpResourcesTool', 'ReadMcpResourceTool', 'BashOutput', 'KillShell', 'Monitor', 'SendMessage', 'ListAgents']);
const WRITE_TOOLS = { Edit: 'file_path', Write: 'file_path', MultiEdit: 'file_path', NotebookEdit: 'notebook_path' };
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);
const INTERPRETERS = new Set(['python', 'python3', 'node', 'ruby', 'perl', 'php', 'deno', 'bun', 'pwsh']);
const DB_CLIS = new Set(['psql', 'mysql', 'mariadb', 'sqlite3', 'mongosh', 'mongo', 'redis-cli', 'sqlcmd', 'cockroach', 'clickhouse-client', 'duckdb']);
const MCP_READ_VERB = /^(get|list|search|read|query|fetch|find|view|describe|show|lookup|retrieve|count|check|resolve|download|export|inspect|preview|suggest|guide|batch_get|whoami|status)(_|$)/i;
const GIT_READ_SUBS = new Set(['status', 'log', 'show', 'diff', 'blame', 'grep', 'ls-files', 'ls-tree', 'rev-parse', 'describe', 'shortlog', 'cat-file', 'rev-list', 'merge-base', 'name-rev', 'for-each-ref', 'show-ref', 'symbolic-ref', 'fetch', 'remote', 'config', 'help', 'version', 'whatchanged', 'reflog', 'count-objects', 'check-ignore', 'var', 'worktree', 'branch', 'tag', 'stash']);

// ------------------------------------------------------------------ loading & merging

function readYaml(file) {
  const doc = yaml.parse(fs.readFileSync(file, 'utf8')) || {};
  const errs = schema.check('policy', doc);
  if (errs.length) throw new Error(`${file}: ${errs.join('; ')}`);
  return doc;
}

function maxDecision(a, b) { return DECISION_RANK[a] >= DECISION_RANK[b] ? a : b; }
function maxClass(a, b) { return rank(a) >= rank(b) ? a : b; }

// Merge a repo override onto the plugin default. Overrides only tighten unless allow_loosen.
function merge(base, over) {
  if (!over) return { ...base, sources: ['plugin'] };
  const loosen = over.allow_loosen === true;
  const out = JSON.parse(JSON.stringify(base));
  out.sources = ['plugin', 'repo'];
  if (over.mode) out.mode = over.mode;
  out.allow_loosen = loosen;
  if (over.default_class) out.default_class = loosen ? over.default_class : maxClass(base.default_class, over.default_class);
  for (const m of ['enforce', 'warn']) {
    for (const [cls, d] of Object.entries((over.decisions || {})[m] || {})) {
      out.decisions[m][cls] = loosen ? d : maxDecision(base.decisions[m][cls], d);
    }
  }
  out.scratch_roots = [...new Set([...(base.scratch_roots || []), ...(loosen ? over.scratch_roots || [] : [])])];
  out.secret_paths = [...new Set([...(base.secret_paths || []), ...(over.secret_paths || [])])];
  out.secret_path_exceptions = [...new Set([...(base.secret_path_exceptions || []), ...(loosen ? over.secret_path_exceptions || [] : [])])];
  out.protected_paths = [...(base.protected_paths || []), ...(over.protected_paths || [])];
  // Repo MCP entries go first (they can reclassify); a lower class needs allow_loosen.
  const repoMcp = (over.mcp_tools || []).map((e) => {
    const baseHit = (base.mcp_tools || []).find((b) => b.match.toLowerCase() === e.match.toLowerCase());
    return baseHit && !loosen ? { ...e, class: maxClass(baseHit.class, e.class) } : e;
  });
  out.mcp_tools = [...repoMcp, ...(base.mcp_tools || [])];
  const byId = new Map(out.rules.map((r) => [r.id, r]));
  for (const r of over.rules || []) {
    const existing = byId.get(r.id);
    if (existing) {
      existing.class = loosen && r.override ? r.class : maxClass(existing.class, r.class);
      existing.source = 'repo-override';
    } else {
      if (!r.match && !r.detector) throw new Error(`repo rule ${r.id} needs match or detector`);
      byId.set(r.id, { ...r, source: 'repo' });
    }
  }
  out.rules = [...byId.values()];
  return out;
}

const cache = new Map();
function load(root) {
  const repoFile = root ? path.join(root, '.sir', 'policy.yaml') : null;
  const packs = require('./packs');
  const key = `${repoFile}:${repoFile && fs.existsSync(repoFile) ? fs.statSync(repoFile).mtimeMs : 0}:${root ? packs.packFilesMtime(root) : 0}`;
  if (cache.has(key)) return cache.get(key);
  const base = readYaml(DEFAULT_POLICY);
  let over = null;
  let error = null;
  if (repoFile && fs.existsSync(repoFile)) {
    try { over = readYaml(repoFile); } catch (e) { error = e.message; }
  }
  let p = merge(base, over);
  let overlay = null;
  try { overlay = root ? packs.policyOverlay(root) : null; } catch (e) { error = error || `pack: ${e.message}`; }
  if (overlay) { const allow = p.allow_loosen; p = { ...merge({ ...p, allow_loosen: false }, overlay), sources: [...p.sources, 'packs'], allow_loosen: allow, mode: p.mode }; }
  p.repo_error = error;
  p.version = require('crypto').createHash('sha256').update(JSON.stringify(p.rules) + JSON.stringify(p.decisions)).digest('hex').slice(0, 12);
  cache.set(key, p);
  return p;
}

// ------------------------------------------------------------------ paths

function expand(p, env) {
  let s = String(p);
  if (s === '~' || s.startsWith('~/')) s = path.join(env.home, s.slice(1));
  s = s.replace(/^\$HOME(?=\/|$)/, env.home).replace(/^\$\{HOME\}(?=\/|$)/, env.home);
  s = s.replace(/^\$TMPDIR(?=\/|$)/, env.tmp).replace(/^\$\{TMPDIR\}(?=\/|$)/, env.tmp);
  const d = TMP_DEFAULT.exec(s);
  if (d && DOWNWARD.test(s.slice(d[0].length))) s = env.tmp + s.slice(d[0].length);
  return s;
}

// Canonicalize as the kernel resolves a path: component by component, following each symlink before the next
// component, so `..` after a link leaves the link's target (/tmp/l/.. is the parent of what l points to), and
// /var is /private/var. A component that does not exist yet is kept as written.
function canon(p) {
  const s = String(p);
  const abs = path.isAbsolute(s) ? s : `${process.cwd()}/${s}`;
  let cur = '/';
  let exists = true;
  for (const part of abs.split('/')) {
    if (!part || part === '.') continue;
    // cur is canonical where it exists, so after `..` the next component may exist again: /nope/../tmp.
    if (part === '..') { cur = path.dirname(cur); exists = true; continue; }
    const next = path.join(cur, part);
    if (exists) {
      try { cur = fs.realpathSync(next); continue; } catch { exists = false; }
    }
    cur = next;
  }
  return cur;
}
// A directory joined with a path, without resolving `..` textually first (canon resolves it after links).
const joinRaw = (dir, p) => (path.isAbsolute(p) ? p : `${dir}/${p}`);

function within(child, parent) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function pathInfo(p, cwd, env) {
  const abs = canon(joinRaw(cwd, expand(p, env)));
  const inRepo = within(abs, env.repoRoot);
  const rel = inRepo ? path.relative(env.repoRoot, abs).split(path.sep).join('/') : null;
  return { abs, rel, inRepo, matchPath: rel != null ? rel : abs.replace(/^\/+/, '') };
}

// Scratch = sir's own run dir inside the repo, or temp/memory dirs outside it. A repo that happens
// to live under a temp dir is still a repo: only .sir/runs inside it counts as scratch.
function inScratch(info, env) {
  if (info.inRepo) return info.rel === '.sir/runs' || info.rel.startsWith('.sir/runs/');
  return env.scratch.some((root) => within(info.abs, root));
}

const DEVNULL = new Set(['/dev/null', '/dev/stdout', '/dev/stderr', '/dev/tty']);

// ------------------------------------------------------------------ actions

function gitParts(argv) {
  let k = 1;
  let gitCwd = null;
  while (k < argv.length && argv[k].startsWith('-')) {
    const o = argv[k];
    if (o === '-C') { gitCwd = argv[k + 1]; k += 2; continue; }
    if (o === '-c' || o === '--namespace' || o === '--git-dir' || o === '--work-tree') { k += 2; continue; }
    k++;
  }
  return { sub: argv[k] || null, args: argv.slice(k + 1), gitCwd };
}

function nonFlags(args) { return args.filter((a) => !a.startsWith('-')); }

function segmentWrites(seg) {
  const a = seg.argv;
  const nf = nonFlags(a.slice(1));
  switch (seg.cmd) {
    case 'tee': return nf;
    case 'rsync': return nf.length >= 2 && !nf[nf.length - 1].includes(':') ? [nf[nf.length - 1]] : [];
    case 'cp': case 'install': case 'ln': return copyTargets(a.slice(1)).dests;
    // mv takes its sources away: each is written too, so a move inside a temp copy is a temp write (isTempWrite).
    case 'mv': { const t = copyTargets(a.slice(1)); return [...new Set([...t.dests, ...t.ops])]; }
    case 'tar': case 'bsdtar': case 'gtar': return tarWrites(a.slice(1));
    case 'touch': case 'mkdir': case 'truncate': case 'rm': case 'rmdir': case 'unlink': case 'shred': return nf;
    case 'chmod': case 'chown': case 'chgrp': return nf.slice(1);
    case 'sed': case 'gsed': case 'perl': return inPlaceFiles(seg.cmd === 'perl', a.slice(1));
    case 'dd': return a.filter((x) => x.startsWith('of=')).map((x) => x.slice(3));
    default: return [];
  }
}

// cp, mv, install and ln: where they write, and their operands. The destination is the last operand, or, with GNU's
// -t DIR (--target-directory, also at the end of a cluster: -vt), DIR, every operand then being a source. Both
// readings are kept, so an option the parser misreads only adds a destination.
function copyTargets(args) {
  const dests = [];
  const ops = [];
  for (let k = 0; k < args.length; k++) {
    const x = args[k];
    if (x === '--') { ops.push(...args.slice(k + 1)); break; }
    if (x === '--target-directory') { if (args[k + 1] != null) dests.push(args[++k]); continue; }
    if (x.startsWith('--target-directory=')) { dests.push(x.slice('--target-directory='.length)); continue; }
    if (x.startsWith('-') && x !== '-') {
      const t = !x.startsWith('--') && /t(.*)$/.exec(x.slice(1));
      if (t && t[1]) dests.push(t[1]);
      else if (t && args[k + 1] != null) dests.push(args[++k]);
      continue;
    }
    ops.push(x);
  }
  if (dests.length || ops.length >= 2) dests.push(...ops.slice(-1));
  return { dests, ops };
}

// What tar writes: extracting, the -C directory (else the one it runs in; anywhere with -P); creating, appending or
// updating, the -f archive. Short options are read as GNU and BSD tar do, old-style bundles (`tar xzf a.tgz -C d`)
// included; an option it does not know takes no value, so its value is read as a member name.
const TAR_LONG = ['extract', 'get', 'create', 'append', 'update', 'catenate', 'concatenate', 'delete', 'absolute-names', 'file', 'directory', 'listed-incremental'];
function tarWrites(args) {
  const VALUE = 'fCbTXKNgFLVHIs';
  let mode = '';
  let absolute = false;
  const files = [];
  const dirs = [];
  const take = (c, v) => { if (c === 'f' || c === 'g') files.push(v); else if (c === 'C') dirs.push(v); };
  for (let k = 0; k < args.length; k++) {
    const x = args[k];
    if (x === '--') break;
    const long = /^--([a-z-]+)(?:=(.*))?$/.exec(x);
    if (long) {
      const [, name, v] = long;
      // GNU and BSD tar take any unambiguous prefix of a long option (`--ext`, `--dir=`). Every option the prefix may
      // stand for counts, so an ambiguous one (which tar refuses) only adds writes.
      const as = TAR_LONG.filter((o) => o.startsWith(name));
      if (as.some((o) => ['extract', 'get'].includes(o))) mode += 'x';
      if (as.some((o) => ['create', 'append', 'update', 'catenate', 'concatenate', 'delete'].includes(o))) mode += 'c';
      if (as.includes('absolute-names')) absolute = true;
      const valued = as.filter((o) => ['file', 'directory', 'listed-incremental'].includes(o));
      if (valued.length) { const val = v != null ? v : args[++k]; for (const o of valued) take(o === 'directory' ? 'C' : 'f', val); }
      continue;
    }
    // An old-style bundle is the first word, with no dash: each of its letters that takes a value takes the next word.
    const bundle = k === 0 && !x.startsWith('-');
    if (!bundle && !/^-[^-]/.test(x)) continue;
    const letters = bundle ? x : x.slice(1);
    for (let j = 0; j < letters.length; j++) {
      const c = letters[j];
      if (c === 'x') mode += 'x';
      else if ('cruA'.includes(c)) mode += 'c';
      if (c === 'P') absolute = true;
      if (!VALUE.includes(c)) continue;
      if (bundle) { take(c, args[++k]); continue; }
      take(c, j < letters.length - 1 ? letters.slice(j + 1) : args[++k]);
      break;
    }
  }
  const out = [];
  if (mode.includes('x')) out.push(...(absolute ? ['/'] : dirs.length ? dirs : ['.']));
  if (mode.includes('c')) out.push(...files.filter((f) => f != null && f !== '-'));
  return out.filter((w) => w != null);
}

// The files `sed -i` or `perl -i` rewrites: its operands less the script. The script is the word after each -e or
// -f (sed's --expression, --file; perl's -e, -E), also at the end of a switch cluster (`-ne`, `perl -0pe`), or,
// with none of them, the first operand. Review stages lost turns to `sed -i.bak -e 's/a/b/' $D/f` judged as a
// write to `s/a/b/`. In a cluster, -i takes the rest as its backup suffix (`-0pi`, `-ni.bak` are in place too);
// BSD sed takes the next word after a bare -i as the suffix, and `-i ''` is its empty one (read as GNU sed's
// script instead, '' changes no file). A switch the parser does not know leaves its value an operand, so an
// unsure reading only adds files.
function inPlaceFiles(perl, args) {
  let inPlace = false;
  let script = false;
  const ops = [];
  for (let k = 0; k < args.length; k++) {
    const x = args[k];
    if (x === '--') { ops.push(...args.slice(k + 1)); break; }
    if (!x.startsWith('-') || x === '-') { ops.push(x); continue; }
    if (x.startsWith('--')) {
      if (/^--in-place(=|$)/.test(x)) inPlace = true;
      else if (/^--(expression|file)=/.test(x)) script = true;
      else if (x === '--expression' || x === '--file') { script = true; k++; }
      continue;
    }
    for (let j = 1; j < x.length; j++) {
      const c = x[j];
      const last = j === x.length - 1;
      if (c === 'i') { inPlace = true; if (last && !perl && args[k + 1] === '') k++; break; }
      if (perl ? c === 'e' || c === 'E' : c === 'e' || c === 'f') { script = true; if (last) k++; break; }
      if (perl && /[IMmxdDCF]/.test(c)) break; // takes the rest of the cluster as its value
    }
  }
  if (!inPlace) return [];
  return script ? ops : ops.slice(1);
}

function looksLikePath(w) {
  if (!w || w.startsWith('-') || /^[a-z][a-z0-9+.-]*:\/\//i.test(w) || w.includes('$(…)')) return false;
  return w.includes('/') || /^\.?[\w@-]*\.[\w.-]+$/.test(w) || w.startsWith('.') || w.startsWith('~');
}

// $TMPDIR and $HOME stand for the session's own directories only while the command leaves them alone: after
// `TMPDIR=/etc;` (or export, read, for, ${TMPDIR:=…}, an assignment inside $(…) or eval) `$TMPDIR/x` is /etc/x, and
// the gate read it as a temp path (5.26.2). A child-only prefix (`TMPDIR=$D node x`) changes only that command's
// environment, never this shell's expansions. Over-matching is safe: it only makes the gate stricter.
const REBIND_EXPANSION = /\$\{(HOME|TMPDIR):{0,2}=/;
const REBIND_SETTER = /(?<![\w.-])(export|declare|typeset|local|readonly|unset|read|for|select|mapfile|readarray|vared|getopts|printf|zparseopts|sysread|integer|float|let|eval|source)(?![\w-])[^\n;&|]*(?<![\w$])(HOME|TMPDIR)(?!\w)/;
const REBIND_ASSIGN = /(?<![\w$])(HOME|TMPDIR)\+?=/g;
function rebinds(command) {
  const out = new Set();
  const setter = REBIND_SETTER.exec(command);
  if (setter) out.add(setter[2]);
  const exp = REBIND_EXPANSION.exec(command);
  if (exp) out.add(exp[1]);
  const all = [...command.matchAll(REBIND_ASSIGN)].map((m) => m[1]);
  if (!all.length) return out;
  // Child-only prefixes on top-level segments are the only assignments that leave this shell's value alone.
  let segs = [];
  try { segs = shell.parse(command); } catch { return new Set(['HOME', 'TMPDIR']); }
  const prefix = { HOME: 0, TMPDIR: 0 };
  for (const s of segs) if (childOnly(s)) for (const a of s.assignments || []) { const m = /^(HOME|TMPDIR)\+?=/.exec(a); if (m) prefix[m[1]]++; }
  for (const name of ['HOME', 'TMPDIR']) if (all.filter((n) => n === name).length > prefix[name]) out.add(name);
  return out;
}
// Where a rebound $TMPDIR points for the gate: no temp root and no repository, so nothing written there is trusted.
const REBOUND_TMP = '/.sir-rebound-TMPDIR';

// Build actions for one tool call.
function actionsFor(toolName, toolInput, env) {
  const input = toolInput || {};
  if (toolName === 'Bash') {
    const command = String(input.command || '');
    const r = rebinds(command);
    if (!r.size) return bashActions(command, env.cwd, env, 0);
    // A rebound $HOME keeps its real value, so the credential rules still match ~/.ssh and the rest; only the scratch
    // dirs under it stop counting as scratch. A rebound $TMPDIR expands to REBOUND_TMP; env.tempRoots stays real.
    const e = { ...env };
    if (r.has('TMPDIR')) e.tmp = REBOUND_TMP;
    if (r.has('HOME')) e.scratch = (env.scratch || []).filter((root) => !within(root, env.home));
    return bashActions(command, env.cwd, e, 0);
  }
  if (WRITE_TOOLS[toolName]) {
    const p = input[WRITE_TOOLS[toolName]];
    return p ? [{ kind: 'write', via: toolName, ...pathInfo(p, env.cwd, env) }] : [{ kind: 'tool', name: toolName }];
  }
  if (toolName === 'Read') return input.file_path ? [{ kind: 'read', via: 'Read', ...pathInfo(input.file_path, env.cwd, env) }] : [];
  if (toolName === 'Grep' || toolName === 'Glob') {
    return input.path ? [{ kind: 'read', via: toolName, ...pathInfo(input.path, env.cwd, env) }] : [{ kind: 'tool', name: toolName }];
  }
  if (toolName.startsWith('mcp__')) return [{ kind: 'mcp', name: toolName }];
  return [{ kind: 'tool', name: toolName }];
}

// Branch a git checkout/switch moves to (null if it does not switch; '?' if unknowable).
function switchTarget(seg) {
  const g = gitParts(seg.argv);
  if (g.sub !== 'checkout' && g.sub !== 'switch') return null;
  const a = g.args;
  if (a.includes('--')) return null;
  const create = a.findIndex((x) => ['-b', '-B', '-c', '-C', '--create', '--force-create', '--orphan'].includes(x));
  if (create >= 0) return a[create + 1] || '?';
  if (a.includes('-')) return '?';
  const nf = nonFlags(a);
  if (nf.length !== 1) return null;
  if (g.sub === 'checkout' && (nf[0] === '.' || nf[0].includes('/') && fs.existsSync(nf[0]))) return null;
  return nf[0];
}

// ------------------------------------------------------------------ shell variables (B1)
// `D=<literal path>; rm -rf $D` was judged as `rm -rf ./$D`. A variable this same command sets, once, to a
// literal path, where it certainly ran in this shell before the use, now resolves to that path, so the use gets
// exactly the decision the literal path gets. Anything less certain stays unresolved and is judged as before.

// Shell variables the shells themselves read or rewrite (bash and zsh): never resolved, and assigning one
// resolves nothing in that command.
const SHELL_VARS = new Set(('IFS CDPATH PWD OLDPWD HOME TMPDIR PATH ENV BASH_ENV SHELLOPTS BASHOPTS GLOBIGNORE PROMPT_COMMAND ' +
  'RANDOM SRANDOM SECONDS LINENO EPOCHSECONDS EPOCHREALTIME OPTIND OPTARG OPTERR REPLY UID EUID PPID SHLVL GROUPS FUNCNAME ' +
  'DIRSTACK PIPESTATUS FIGNORE HISTFILE HISTSIZE HISTFILESIZE MAILPATH MAIL TIMEFORMAT POSIXLY_CORRECT SHELL TERM ' +
  'FPATH ZDOTDIR NULLCMD READNULLCMD KEYTIMEOUT WORDCHARS TMPPREFIX ARGC SAVEHIST TTY TRY_BLOCK_ERROR ERRNO ' +
  'path cdpath fpath manpath mailpath module_path psvar argv status pipestatus options parameters commands functions ' +
  'aliases builtins history jobstates jobtexts dirstack mapfile watch signals match mbegin mend reply KEYBOARD_HACK USERNAME ' +
  'histchars LOGNAME prompt PROMPT PROMPT2 PROMPT3 PROMPT4 RPROMPT RPROMPT2 SPROMPT ZBEEP zle_bracketed_paste').split(' '));
const SHELL_VAR_PREFIX = /^(BASH|ZSH|COMP|HIST|LC_|PS\d|_)/;
// Builtins and keywords that can set or unset a variable, or run code the gate cannot see: none resolves.
const VAR_SETTERS = new Set(['declare', 'typeset', 'local', 'export', 'readonly', 'unset', 'read', 'mapfile', 'readarray',
  'getopts', 'let', 'eval', 'source', '.', 'trap', 'alias', 'unalias', 'setopt', 'unsetopt', 'shopt', 'emulate', 'enable',
  'zmodload', 'vared', 'zparseopts', 'zstyle', 'zle', 'sysread', 'integer', 'float', 'coproc', 'select', 'function', 'for',
  'case', 'esac', 'fi', 'done', 'until', '[[', 'autoload', 'zcompile', 'noglob', 'compgen']);
// Wrappers that can run a builtin in this shell, and whose options the parser cannot be sure of (`command -p source`).
const SHELL_WRAPPERS = new Set(['command', 'builtin', 'exec', 'time', 'nocorrect', '-']);
// Shell builtins (bash and zsh, with zsh's module builtins): unlike an external program, one can set a variable
// in this shell, and its option or target name may come from an expansion (`F=-v; N=D; printf $F $N x`). A
// builtin outside SAFE_BUILTINS with an expansion in its arguments resolves nothing in that command.
const BUILTINS = new Set(('alias bg bind break builtin caller cd command compgen complete compopt continue declare dirs disown echo ' +
  'enable eval exec exit export false fc fg getopts hash help history jobs kill let local logout mapfile popd printf pushd pwd ' +
  'read readarray readonly return set shift shopt source suspend test times trap true type typeset ulimit umask unalias unset wait ' +
  '. : [ autoload bindkey bye cap chdir clone comparguments compcall compctl compdescribe compfiles compgroups compquote comptags ' +
  'comptry compvalues disable echotc echoti emulate float functions getcap getln hashinfo integer limit log noglob print pushln r ' +
  'rehash sched setcap setopt stat strftime sysread syswrite unfunction unhash unlimit unsetopt vared whence where which ' +
  'zcompile zformat zftp zle zmodload zparseopts zprof zpty zregexparse zsocket zstat zstyle ztcp zselect zcurses zsystem private ' +
  'zgetattr zsetattr zdelattr zlistattr').split(' '));
// Builtins that cannot set a variable whatever their arguments.
const SAFE_BUILTINS = new Set(['echo', 'true', 'false', ':', 'test', '[', 'cd', 'pwd', 'type', 'whence', 'where', 'which', 'kill', 'umask', 'exit', 'return']);
// `set` options that change no variable and no expansion.
const SAFE_SET = /^([-+][euxo]+|[-+]o|pipefail|errexit|nounset|xtrace)$/;
// Expansions that can assign (arithmetic, ${D:=x}, zsh ${D::=x}, subscripts) or that the parser does not follow.
// `${TMPDIR:-/tmp}` assigns nothing (TMP_DEFAULT, below).
const HAZARD = /\$\[|\$\{(?![A-Za-z_][A-Za-z0-9_]*\}|TMPDIR:-\/tmp\/?\})|\$\(\(|^[A-Za-z_][A-Za-z0-9_]*(\[|\+=)|\$[A-Za-z_][A-Za-z0-9_]*\[/;
const LITERAL = /^[A-Za-z0-9_./+:@%,=-]+$/;
// `${TMPDIR:-/tmp}` is $TMPDIR, or /tmp when it is unset or empty: a temp root either way, so it resolves as
// $TMPDIR does (a review stage's `T=${TMPDIR:-/tmp}/sir-probe-x; rm -rf $T` was judged as `rm -rf ./$T`). The two
// readings agree only on paths that never climb out with `..`, so after it, and after a name set to it, the path
// may hold no `.` or `..` component, as after a mktemp name (resolveWord).
const TMP_DEFAULT = /^\$\{TMPDIR:-\/tmp\/?\}(?=\/|$)/;
const DOWNWARD = /^(\/(?!\.\.?(\/|$))[A-Za-z0-9_+:@%,=-][A-Za-z0-9_.+:@%,=-]*)*\/?$/;
// Assignments before an external command (`TMPDIR=$D node x`) go to its environment only, never to this shell's.
const childOnly = (s) => !!s.cmd && !s.cmdUnknown && !BUILTINS.has(s.cmd) && !VAR_SETTERS.has(s.cmd) && !SHELL_WRAPPERS.has(s.cmd) && !s.wrappers.some((w) => SHELL_WRAPPERS.has(w));
// `!` only negates a pipeline's status: it opens no compound command.
const clauseWords = (s) => (s.keywords || []).filter((k) => k !== '!');

const isShellVar = (n) => SHELL_VARS.has(n) || SHELL_VAR_PREFIX.test(n);

// The literal value of `NAME=value`, or null. It may start with $HOME or $TMPDIR, as a path in the gate may.
function literalValue(word, params, env) {
  const eq = word.indexOf('=');
  let value = word.slice(eq + 1);
  const ps = (params || []).filter((p) => p.at > eq);
  if (ps.length > 1 || (ps.length === 1 && (ps[0].at !== eq + 1 || !['HOME', 'TMPDIR'].includes(ps[0].name)))) return null;
  let base = '';
  const d = !ps.length && TMP_DEFAULT.exec(value);
  if (d) { base = env.tmp; value = value.slice(d[0].length); if (!DOWNWARD.test(value)) return null; }
  if (ps.length) { base = ps[0].name === 'HOME' ? env.home : env.tmp; value = value.slice(ps[0].len); if (value && !value.startsWith('/')) return null; }
  if (value.includes('$') || (!base && !value) || (value && !LITERAL.test(value))) return null;
  return base + value;
}

// `NAME=$(mktemp -d …)`: a new directory under an OS temp root, whatever its name. The value stands for it, and
// resolveWord gives it only to `$NAME` or `$NAME/<literal>`, since a failed mktemp leaves NAME empty and a glob or
// `..` after it could then reach /. A template elsewhere (relative without -t, -p <dir>) is not temporary.
const MKTEMP_MARK = '/.sir-mktemp-';
function mktempValue(sub, name, env) {
  const w = String(sub).trim().split(/\s+/);
  if (w[0] !== 'mktemp') return null;
  let t = false;
  let dirOk = false;
  const pos = [];
  for (let i = 1; i < w.length; i++) {
    const x = w[i];
    if (/^-[dqu]+$/.test(x)) { if (x.includes('d')) dirOk = true; continue; }
    if (x === '--directory') { dirOk = true; continue; }
    if (x === '-t') { t = true; if (w[i + 1] && !w[i + 1].startsWith('-')) pos.push(w[++i]); continue; }
    if (x.startsWith('-')) return null; // -p, --tmpdir, --suffix…: another directory
    pos.push(x);
  }
  if (!dirOk || pos.length > 1 || pos.some((p) => !LITERAL.test(p.replace(/^\$TMPDIR\//, '')))) return null;
  let root = env.tmp;
  if (pos.length) {
    const p = expand(pos[0], env);
    if (path.isAbsolute(p)) root = path.dirname(p);
    else if (!t || p.includes('/')) return null;
  }
  const r = canon(root);
  const roots = tempRoots(env);
  if (!roots.some((x) => x === r || within(r, x))) return null;
  return `${r}${MKTEMP_MARK}${name}`;
}

// The command word is exactly one `$NAME` (or `"$NAME"`, `${NAME}`).
const pureParam = (s) => !!(s.argvParams[0] && s.argvParams[0].length === 1 && s.argvParams[0][0].at === 0 && s.argvParams[0][0].len === s.argv[0].length);
// The command word is `$NAME`s and literal text only (`$W/.venv/bin/python`): no other expansion, no glob.
function paramWord(s) {
  const ps = s.argvParams[0] || [];
  if (!ps.length) return false;
  let t = s.argv[0];
  for (const p of [...ps].reverse()) t = t.slice(0, p.at) + t.slice(p.at + p.len);
  return !/[$`*?[…]/.test(t);
}
// A value a command word may take: literal words, split by bash on blanks (`E="rm -rf"; $E x` is `rm -rf x`).
const COMMAND_VALUE = /^[A-Za-z0-9_./+:@%,= \t-]+$/;

// For each segment, the variables resolved where it runs (a Map), or null when nothing in the command resolves.
// `scopes.cmd` holds the values a command word may take, and `scopes.names` every name the command sets or
// mentions. With `defer`, a segment whose command word is one `$NAME` is judged in a second pass (commandScopes).
// The segments of plain `for NAME in …; do …; done` loops (not nested, nothing assigned in the body), or null when
// the command has a loop or conditional of any other shape. Such a loop can change no variable but its own, which the
// mention check keeps unresolved, so a variable set before it stays resolved inside and after it.
function plainForLoops(segs) {
  const inLoop = new Set();
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.cmd !== 'for') { if (clauseWords(s).length || ['done', 'fi', 'esac', 'then', 'do', 'elif', 'else'].includes(s.cmd)) return null; continue; }
    if (s.keywords && s.keywords.length) return null;
    if (s.argv[2] !== 'in' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(s.argv[1] || '') || s.parens) return null;
    let j = i + 1;
    if (!segs[j] || segs[j].keywords.length !== 1 || segs[j].keywords[0] !== 'do') return null;
    for (; j < segs.length && segs[j].cmd !== 'done'; j++) {
      const b = segs[j];
      if (b.cmd === 'for' || (b.assignments.length && !childOnly(b)) || (j > i + 1 && b.keywords.length) || b.parens !== s.parens) return null;
    }
    if (j >= segs.length || segs[j].argv.length !== 1 || segs[j].keywords.length) return null;
    for (let k = i; k <= j; k++) inLoop.add(k);
    i = j;
  }
  return inLoop;
}

function variableScopes(segs, env, defer = false) {
  const counts = new Map();
  const tokens = new Set();
  const loops = plainForLoops(segs);
  if (!loops) return null;
  for (const [idx, s] of segs.entries()) {
    const looped = loops.has(idx);
    // A subshell cannot change this shell's variables, so one may run between the assignment and the use; its own
    // assignments never resolve (below). A { } group can: its assignments never resolve either (below), and one
    // assigned once outside it resolves inside and after it. `((…))` arithmetic assigns in this shell: nothing resolves.
    if (s.sepBefore === ';;' || (clauseWords(s).length && !looped)) return null;
    if (s.sepBefore === '(' && s.parens - s.parensLow >= 2) return null;
    if (s.cmd && VAR_SETTERS.has(s.cmd) && !(looped && ['for', 'done'].includes(s.cmd))) return null;
    if (s.wrappers.some((w) => SHELL_WRAPPERS.has(w))) return null;
    // The command word itself an expansion (`$X -v D x`), or a builtin given one: either may set a variable.
    if ((s.cmdUnknown || (s.argv[0] && s.argv[0].includes('$'))) && !(defer && paramWord(s))) return null;
    if (s.cmd && BUILTINS.has(s.cmd) && !SAFE_BUILTINS.has(s.cmd) && s.argv.slice(1).some((w) => w.includes('$') || w.includes('`'))) return null;
    if (s.cmd === 'set' && !s.argv.slice(1).every((a) => SAFE_SET.test(a))) return null;
    if (['printf', 'print'].includes(s.cmd) && s.argv.slice(1).some((a) => /^-[A-Za-z]*v/.test(a))) return null;
    if (s.cmd === 'wait' && s.argv.slice(1).some((a) => /^-[A-Za-z]*p/.test(a))) return null;
    // An argument whose every `$` is quoted text (`sed 's/${x}/y/'`) expands nothing; the command word may still assign.
    const text = (l) => l && !l.expands && !l.hot && !l.sub && !l.params.length;
    const args = s.argv.filter((w, k) => k === 0 || !text((s.argvLive || [])[k]));
    const words = [...args, ...s.assignments, ...s.redirects.filter((r) => !r.dup).map((r) => r.target)];
    if (words.some((w) => HAZARD.test(w))) return null;
    if (s.heredocs.some((h) => !h.quotedDelim && /\$\[|\$\{|\$\(\(/.test(h.body))) return null;
    for (const a of s.assignments) {
      const n = a.slice(0, a.indexOf('='));
      if (isShellVar(n) && !childOnly(s)) return null;
      counts.set(n, (counts.get(n) || 0) + 1);
    }
    // Every name a word mentions outside a $NAME reference: `wait -p D`, `[ x -eq D=0 ]`, `zparseopts a:=D`.
    s.argv.forEach((w, i) => {
      let t = w;
      for (const p of [...(s.argvParams[i] || [])].reverse()) t = t.slice(0, p.at) + ' ' + t.slice(p.at + p.len);
      for (const m of t.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) tokens.add(m[0]);
    });
    const mention = (w, params) => {
      let t = String(w);
      for (const p of [...(params || [])].reverse()) t = t.slice(0, p.at) + ' ' + t.slice(p.at + p.len);
      for (const m of t.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) tokens.add(m[0]);
    };
    for (const r of s.redirects) if (!r.dup) mention(r.target, r.params);
    // A value can name a variable too: `N=D=x; eval "$N"`.
    s.assignments.forEach((a, k) => mention(a.slice(a.indexOf('=') + 1), (s.assignParams[k] || []).map((q) => ({ ...q, at: q.at - a.indexOf('=') - 1 })).filter((q) => q.at >= 0)));
  }
  const known = new Map();
  const chain = new Map(); // set inside an && list: certain only while the list goes on with &&
  const knownCmd = new Map();
  const chainCmd = new Map();
  const scopes = [];
  scopes.cmd = [];
  scopes.names = new Set([...counts.keys(), ...tokens]);
  const strict = new Set(); // names set to ${TMPDIR:-/tmp}…: only a downward path may follow them
  // Every segment of this and-or list so far is a bare literal assignment, which cannot fail: an assignment after
  // them is as certain as the list's first (`W=a && D=b && test ! -e $D; diff … >> $D`).
  let lead = true;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const op = i === 0 ? 'start' : s.sepBefore;
    if (['start', ';', '\n', '&'].includes(op)) lead = true;
    else if (op !== '&&') lead = false;
    const sure = lead;
    lead = lead && !s.cmd && s.assignments.length > 0 && !s.subs.length && !s.redirects.length && !s.heredocs.length && !s.pipedFrom &&
      !s.parens && !s.braces && !(s.keywords || []).length && !s.wrappers.length;
    // A group right after && goes on with that list, all of it and its redirection (the `}` segment); nothing in
    // a group changes the chain, so it stays as the group found it.
    const keepsChain = op === '{' ? s.openedAfter === '&&' : op === '&&' || op === '}' || s.braces > 0;
    if (!keepsChain) { chain.clear(); chainCmd.clear(); }
    scopes.push(Object.assign(new Map([...known, ...chain]), { strict }));
    scopes.cmd.push(new Map([...knownCmd, ...chainCmd]));
    // Only a bare assignment sets the variable in this shell: a wrapper (`env D=x`, `D=x nohup`) gives it to a child
    // only, and zsh skips an assignment whose redirection fails, then goes on.
    if (s.cmd || !s.assignments.length || s.pipedFrom || s.wrappers.length || s.redirects.length || s.heredocs.length || (s.keywords || []).length) continue;
    // Set inside a subshell: gone when it ends, and resolving it inside is not worth the scoping. Inside a group it
    // may not run at all (`x || { D=y; }`).
    if (s.parens > 0 || s.braces > 0) continue;
    const next = segs[i + 1] ? segs[i + 1].sepBefore : null;
    if (next === '|' || next === '|&') continue;
    // An and-or list sent to the background runs in a subshell.
    let j = i + 1;
    while (j < segs.length && ['&&', '||', '|', '|&'].includes(segs[j].sepBefore)) j++;
    if (j < segs.length && segs[j].sepBefore === '&') continue;
    const into = ['start', ';', '\n', '&'].includes(op) || (op === '&&' && sure) ? known : op === '&&' ? chain : null;
    if (!into) continue;
    const intoCmd = into === known ? knownCmd : chainCmd;
    s.assignments.forEach((a, k) => {
      const n = a.slice(0, a.indexOf('='));
      if (counts.get(n) !== 1 || tokens.has(n)) return;
      let v = literalValue(a, s.assignParams[k], env);
      if (v == null && a.slice(a.indexOf('=') + 1) === '$(…)' && s.subs.length === 1) v = mktempValue(s.subs[0], n, env);
      if (v != null) into.set(n, v);
      if (v != null && TMP_DEFAULT.test(a.slice(a.indexOf('=') + 1))) strict.add(n);
      const raw = a.slice(a.indexOf('=') + 1);
      if (!(s.assignParams[k] || []).length && COMMAND_VALUE.test(raw) && raw.trim()) intoCmd.set(n, raw.trim());
    });
  }
  return scopes;
}

// A word with every $NAME in it replaced by its value, or the word unchanged unless each one resolves.
function resolveWord(text, params, vars) {
  if (!params || !params.length || !vars.size) return text;
  if (text.startsWith('~') || text.startsWith('=')) return text;
  let out = '';
  let pos = 0;
  for (const p of params) {
    const v = vars.get(p.name);
    const after = text[p.at + p.len];
    if (v == null || (after !== undefined && after !== '/')) return text;
    if ((v.includes(MKTEMP_MARK) || (vars.strict && vars.strict.has(p.name))) && !DOWNWARD.test(text.slice(p.at + p.len))) return text;
    out += text.slice(pos, p.at) + v;
    pos = p.at + p.len;
  }
  out += text.slice(pos);
  // A $ left over is another expansion ($(…), $1, an escaped $): the word stays as it was.
  const literalParts = text.split('').filter((c, idx) => !params.some((p) => idx >= p.at && idx < p.at + p.len)).join('');
  return literalParts.includes('$') ? text : out;
}

// The segment with its arguments and redirection targets resolved; the command word itself never is.
function resolveSegment(seg, vars) {
  if (!vars || !vars.size) return seg;
  const argv = seg.argv.map((w, i) => (i === 0 ? w : resolveWord(w, seg.argvParams[i], vars)));
  const redirects = seg.redirects.map((r) => (r.dup ? r : { ...r, target: resolveWord(r.target, r.params, vars) }));
  if (argv.every((w, i) => w === seg.argv[i]) && redirects.every((r, i) => r.target === seg.redirects[i].target)) return seg;
  // A word that resolved holds a literal now (G27 does not read it as an expansion the command chooses).
  const argvLive = (seg.argvLive || []).map((l, i) => (argv[i] !== seg.argv[i] ? shell.NOLIVE : l));
  return { ...seg, argv, redirects, argvLive, text: argv.join(' ') };
}

// ------------------------------------------------------------------ command words (G23)
// `E=rm; $E -rf /x` ran a command the gate never saw. A command word that is one `$NAME`, set once in this same
// command to literal words, resolves to them (a second pass checks the result as B1 checks any command), so it
// gets exactly the literal command's decision. Any other command word that is not a plain literal is hidden:
//  - `$NAME` this command never sets or mentions, a glob that names a path, or `$(…)` of a lookup such as
//    `which x`: its value comes from outside the command, so the segment is judged as every command it could be
//    (CANDIDATE_COMMANDS, and as a wrapper whose command follows) and denied when any of them would be;
//  - anything else (a name this command sets or mentions, `${…}`, `$(…)` of anything else, a bare glob, a
//    nested shell's text): the command chooses it, so the segment is denied.

// Every command a rule judges by name. test/gate-cmd-var.test.js checks this list against the detectors' source.
const CANDIDATE_COMMANDS = ['rm', 'rmdir', 'unlink', 'shred', 'find', 'git', 'mv', 'cp', 'install', 'ln', 'rsync', 'tee', 'touch',
  'mkdir', 'truncate', 'chmod', 'chown', 'chgrp', 'sed', 'gsed', 'perl', 'dd', 'tar', 'bsdtar', 'gtar', 'terraform', 'tofu', 'pulumi', 'kubectl', 'helm', 'oc',
  'docker', 'podman', 'aws', 'az', 'gcloud', 'cdk', 'cdktf', 'gh', 'npm', 'pnpm', 'yarn', 'bun', 'pip', 'pip3', 'brew', 'apt', 'apt-get',
  'yum', 'dnf', 'zypper', 'apk', 'pacman', 'cargo', 'go', 'gem', 'pipx', 'uv', 'twine', 'dotnet', 'nuget', 'curl', 'wget', 'http',
  'https', 'xh', 'scp', 'sftp', 'ssh', 'nc', 'ncat', 'netcat', 'telnet', 'ftp', 'socat', 'xargs', 'eval', 'source', '.', 'node',
  'nodejs', 'hash', 'echo', 'printf', 'cat', 'security', 'op', 'heroku', 'pass', ...SHELLS, ...INTERPRETERS, ...DB_CLIS];
// `$(…)` whose output is a path the command cannot choose: one lookup with literal one-word arguments.
const LOOKUP = /^(which [A-Za-z0-9_.+-]+|command -v [A-Za-z0-9_.+-]+|git rev-parse --show-toplevel|pwd|npm bin)$/;

// The command words in `segs` resolved where the command sets them, with the variable scopes of the result.
function commandScopes(segs, env) {
  const first = variableScopes(segs, env, true);
  if (!first) return { segs, scopes: null, names: null };
  let changed = false;
  const next = segs.map((s, i) => {
    if (!s.cmdUnknown || !paramWord(s)) return s;
    if (!pureParam(s)) {
      // A variable prefix B1 resolves to a literal path: `W=<path>; $W/.venv/bin/python`.
      const w = resolveWord(s.argv[0], s.argvParams[0], first[i]);
      if (w === s.argv[0] || /[$`*?[]/.test(w)) return s;
      changed = true;
      return { ...s, argv: [w, ...s.argv.slice(1)], argvParams: [[], ...s.argvParams.slice(1)], argvLive: [shell.NOLIVE, ...(s.argvLive || []).slice(1)], cmd: w.split('/').pop(), text: [w, ...s.argv.slice(1)].join(' '), cmdUnknown: false, quotedCommand: false };
    }
    const v = first.cmd[i].get(s.argvParams[0][0].name);
    if (v == null) return s;
    const words = v.split(/[ \t]+/);
    if ((words.length > 1 && s.quotedCommand) || words[0].startsWith('-') || shell.WRAPPERS.has(words[0]) || shell.LEADING_KEYWORDS.has(words[0])) return s;
    if (['timeout', 'gtimeout'].includes(words[0].split('/').pop())) return s;
    changed = true;
    const argv = [...words, ...s.argv.slice(1)];
    return { ...s, argv, argvParams: [...words.map(() => []), ...s.argvParams.slice(1)], argvLive: [...words.map(() => shell.NOLIVE), ...(s.argvLive || []).slice(1)], cmd: words[0].split('/').pop(), text: argv.join(' '), cmdUnknown: false, quotedCommand: false };
  });
  if (!changed) return { segs, scopes: first.some((m, i) => segs[i].cmdUnknown) ? null : first, names: first.names };
  const scopes = variableScopes(next, env);
  return scopes ? { segs: next, scopes, names: first.names } : { segs, scopes: null, names: first.names };
}

// How a segment with a hidden command word is judged: 'candidates', or 'deny' when the command chooses it.
function hiddenMode(seg, names, depth) {
  const w = seg.argv[0];
  if (depth > 0) return 'deny';
  if (paramWord(seg)) return names && seg.argvParams[0].every((p) => !names.has(p.name)) ? 'candidates' : 'deny';
  if (!w.includes('$') && !w.includes('`')) return w.includes('/') && !w.includes('<(…)') ? 'candidates' : 'deny';
  if (/^(\$\(…\))+([A-Za-z0-9_./+-]*)$/.test(w) && seg.subs.length && seg.subs.every((x) => LOOKUP.test(x.trim()))) return 'candidates';
  return 'deny';
}

// Every segment the hidden command word could make of this one.
function candidateSegs(seg, env, hops) {
  const rest = seg.argv.slice(1);
  const restParams = seg.argvParams.slice(1);
  const extra = (env.policy.rules || []).map((r) => /^Bash\(([^\s*()]+)/.exec(r.match || '')).filter(Boolean).map((m) => m[1]);
  const as = (argv, params) => ({ ...seg, argv, argvParams: params, cmd: argv[0].split('/').pop(), text: argv.join(' '), subs: [], cmdUnknown: false, quotedCommand: false });
  const out = [...new Set([...CANDIDATE_COMMANDS, ...extra])].map((c) => as([c, ...rest], [[], ...restParams]));
  // G27: split where the word's expansions are (`rm${IFS}-rf${IFS}/x` is `rm -rf /x`).
  const split = seg.argv[0].replace(/\$\{?[A-Za-z_][A-Za-z0-9_]*\}?/g, ' ').split(/\s+/).filter(Boolean);
  if (split.length > 1 && !/[$`*?[]/.test(split[0])) out.push(as([...split, ...rest], [...split.map(() => []), ...restParams]));
  // As a wrapper (sudo, env, nohup, time …), the command is a later word.
  for (let k = 0; k < rest.length && hops < 2; k++) {
    if (rest[k].startsWith('-') || /^[A-Za-z_][A-Za-z0-9_]*=/.test(rest[k])) continue;
    const s = as(rest.slice(k), restParams.slice(k));
    s.cmdUnknown = /[$`*?[]/.test(rest[k]);
    out.push(s);
  }
  return out;
}

// ------------------------------------------------------------------ blind spots (G26, G27)
// Words that open or close a compound command (lib/shell.js marks groups and subshells).
const COMPOUND_WORDS = new Set(['fi', 'done', 'esac', 'for', 'select', 'case', 'function', 'foreach', 'end', 'coproc']);
// Builtins that may turn errexit off in ways the gate does not parse.
const ERREXIT_CHANGERS = new Set(['eval', 'source', '.', 'setopt', 'unsetopt', 'emulate', 'shopt', 'trap', 'enable', 'disable', 'alias', 'unalias']);
const CD_SHADOWERS = new Set(['alias', 'enable', 'disable', 'hash']);
// Values an argument the command chooses may take: the flags that turn a judged command destructive, and a path
// outside the repository.
const ARG_CANDIDATES = ['-rf', '-f', '--force', '--hard', '-D', '--delete', '--mirror', '-delete', '-fdx', '+HEAD', '/'];
// `$(…)` of a lookup whose output the command cannot choose, and that never starts with - + or :.
const ARG_LOOKUP = /^(git (branch --show-current|rev-parse( --abbrev-ref| --short)? HEAD|rev-parse --show-toplevel|symbolic-ref --short HEAD)|pwd|which [\w.+-]+|command -v [\w.+-]+|date( \+[%\w:.-]+)?|npm bin|mktemp( -d)?( -t [\w.-]+)?( [\w./-]*X{3,}[\w.]*)?)$/;
// A list of branch names (never starting with -), filtered by line only.
const REF_LIST = /^git (branch|for-each-ref)( --?[\w-]+(=\S+)?)*( [\w/*.-]+)*(\s*\|\s*(grep( -[vEiFw]+)* ('[^']*'|"[^"]*"|\S+)|head( -n)? ?-?\d*|tail( -n)? ?-?\d*|sort( -u)?|uniq|sed 's\/\^[ *+]*\/\/'|tr -d '[ *+]*'))*$/;
const lookupSub = (x) => ARG_LOOKUP.test(x.trim()) || REF_LIST.test(x.trim());
// Tool setup whose output eval runs: left opaque, as before (the gate cannot see it; it is the tool's own shell code).
const EVAL_SETUP = /^((\S*\/)?(pyenv|rbenv|nodenv|goenv|jenv) init -( \w+)?|(\S*\/)?direnv (hook|export) \w+|ssh-agent( -[sc])?|(\S*\/)?fnm env( --[\w-]+(=\S+)?)*|(\S*\/)?brew shellenv|(\S*\/)?(mise|rtx|zoxide|starship) (activate|init) \w+|conda shell\.\w+ hook|(\S*\/)?opam env)$/;
const CANDIDATE_SET = new Set(CANDIDATE_COMMANDS);

// Which `$NAME`s the command chooses. With the variable analysis (names), every name it sets or mentions; without
// it (a loop, a function, eval, a nested shell's text), every name the command's text mentions other than as a
// `$` reference (`for f in`, `X=`, `read X`). `$_` (the last argument of the previous command), IFS and the
// positional parameters are always the command's choice.
function chosenNames(command, names) {
  return (n) => {
    if (n === '_' || n === 'IFS' || /^[@*0-9]$/.test(n)) return true;
    if (/^[#?$!-]$/.test(n)) return false; // numbers and option letters: never a flag or a path
    if (names) return names.has(n);
    return new RegExp(`(^|[^\\w\${-])${n}\\b`).test(command);
  };
}

// Names whose every value the gate can list: set exactly once by a bare assignment to a literal (or to a literal
// after a name set the same way: `W=/r; F=$W/x`), or the variable of a `for` over literal words, and mentioned
// nowhere else. Where such a name is set when it is used it holds one of those values; where it is not, its
// value comes from outside the command. Name -> [values]; a `for` over globs that start with a literal directory
// (`for f in src/*.js`) gives 'path': its values are paths under that directory, never a flag.
function onceLiterals(command, segs, env) {
  const vals = new Map();
  const mentions = (n) => (command.match(new RegExp(`(^|[^\\w\${-])${n}\\b`, 'g')) || []).length;
  for (const s of segs) {
    if (s.cmd !== 'for' || s.argv[2] !== 'in' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(s.argv[1] || '')) continue;
    const n = s.argv[1];
    if (isShellVar(n) || mentions(n) !== 1) continue;
    const words = s.argv.slice(3);
    const live = (s.argvLive || []).slice(3);
    if (words.some((w, k) => live[k] && (live[k].params.length || live[k].expands || (live[k].sub && !(words.length === 1 && s.subs.length === 1 && lookupSub(s.subs[0])))))) continue;
    if (words.length === 1 && words[0] === '$(…)' && s.subs.length === 1 && lookupSub(s.subs[0])) { vals.set(n, 'path'); continue; }
    if (words.every((w) => LITERAL.test(w))) vals.set(n, words);
    // Globs under a literal directory, or with a literal suffix (`*.py`): file names, not flags.
    else if (words.every((w) => LITERAL.test(w) || /^[A-Za-z0-9_.+:@%,=-][A-Za-z0-9_.+:@%,=/-]*\/[^$`]*[*?[]/.test(w) || /^[^$`]*[*?[][^$`/]*\.[A-Za-z0-9]+$/.test(w))) vals.set(n, 'path');
  }
  const count = new Map();
  for (const s of segs) for (const a of s.assignments) { const n = a.slice(0, a.indexOf('=')); count.set(n, (count.get(n) || 0) + 1); }
  for (const s of segs) {
    s.assignments.forEach((a, k) => {
      const eq = a.indexOf('=');
      const n = a.slice(0, eq);
      if (count.get(n) !== 1 || isShellVar(n)) return;
      if (mentions(n) !== 1) return;
      // NAME=$(lookup): a path, a branch or a date, never a flag.
      if (a.slice(eq + 1) === '$(…)' && s.subs.length === 1 && lookupSub(s.subs[0])) { vals.set(n, 'path'); return; }
      let v = literalValue(a, s.assignParams[k], env);
      const ps = (s.assignParams[k] || []).filter((p) => p.at > eq);
      const base = ps.length === 1 && ps[0].at === eq + 1 && Array.isArray(vals.get(ps[0].name)) && vals.get(ps[0].name).length === 1 ? vals.get(ps[0].name)[0] : null;
      if (v == null && base != null) {
        const rest = a.slice(ps[0].at + ps[0].len);
        if (!rest || (rest.startsWith('/') && LITERAL.test(rest))) v = base + rest;
      }
      if (v != null) vals.set(n, [v]);
    });
  }
  return vals;
}

// The text a literal producer writes: `echo words`, `printf 'text'`, `printf %s words`, `cat <<'EOF'`. null otherwise.
function literalOutput(seg) {
  if (!seg || seg.subs.length || seg.redirects.some((r) => !r.dup && !/^\/dev\/null$/.test(r.target)) || seg.wrappers.length) return null;
  const args = seg.argv.slice(1);
  if ((seg.argvLive || []).slice(1).some((l) => l.params.length || l.expands || l.sub)) return null;
  if (args.some((a) => a.includes('\\'))) return null;
  if (seg.cmd === 'echo') {
    let k = 0;
    while (k < args.length && /^-[nE]+$/.test(args[k])) k++;
    if (k < args.length && /^-[A-Za-z]+$/.test(args[k])) return null;
    return args.slice(k).join(' ');
  }
  if (seg.cmd === 'printf') {
    if (args.length === 1 && !args[0].includes('%')) return args[0];
    if (args.length > 1 && /^%s(\\n)?$/.test(args[0])) return args.slice(1).join('');
    return null;
  }
  if (seg.cmd === 'cat' && !args.length && seg.heredocs.length === 1) {
    const h = seg.heredocs[0];
    return h.quotedDelim || !/[$`\\]/.test(h.body) ? h.body : null;
  }
  return null;
}

// The scripts a shell (or source) reads from its input: here-strings, process substitutions and a pipe from a
// literal producer. [] when it reads none, null when it reads one the command builds (judged hidden).
function inputScripts(seg) {
  const isShell = SHELLS.has(seg.cmd);
  if (!isShell && seg.cmd !== 'source' && seg.cmd !== '.') return [];
  if (isShell && seg.argv.includes('-c')) return [];
  const ops = nonFlags(seg.argv.slice(1));
  const STDIN = ['-', '/dev/stdin', '/dev/fd/0'];
  const fromStdin = isShell ? seg.argv.includes('-s') || !ops.length || STDIN.includes(ops[0]) : STDIN.includes(ops[0]);
  const fromSub = (ops[0] || '').startsWith('<(') || seg.redirects.some((r) => r.op === '<' && r.target.startsWith('<('));
  const out = [];
  if (fromSub) {
    for (const sub of seg.subs) {
      const ps = shell.parse(sub);
      const t = ps.length === 1 ? literalOutput(ps[0]) : null;
      if (t == null) return null;
      out.push(t);
    }
  }
  if (fromStdin) {
    for (const r of seg.redirects) if (r.op === '<<<') { if (/[$`]/.test(r.target) && !r.quoted) return null; out.push(r.target); }
    if (!isShell) for (const h of seg.heredocs) out.push(h.body);
    if (seg.pipedFrom) {
      const t = seg.producer && !seg.producer.pipedFrom ? literalOutput(seg.producer) : null;
      if (t == null) return null;
      out.push(t);
    }
  }
  return out;
}

// eval's script: its arguments when literal; null when the command builds them; [] (left opaque, as before) when
// they hold only expansions from outside the command.
function evalScript(seg) {
  const live = (seg.argvLive || []).slice(1);
  if (!live.some((l) => l.params.length || l.expands || l.sub)) return [seg.argv.slice(1).join(' ')];
  if (seg.argv.length === 2 && seg.argv[1] === '$(…)' && seg.subs.length === 1 && EVAL_SETUP.test(seg.subs[0].trim())) return [];
  const subsOk = seg.subs.every(lookupSub);
  if (live.some((l) => l.params.some(seg.chosen || (() => true)) || l.expands || (l.sub && !subsOk))) return null;
  return [];
}

// The segment read with each other reading of its wrappers' options.
function wrapperAlts(seg) {
  return (seg.altReadings || []).map((r) => ({ ...seg, ...r, cmd: r.argv[0].split('/').pop(), text: r.argv.join(' '), altReadings: [], subs: [], quotedCommand: false, why: `The options of ${r.wrappers.join(' ')} can be read more than one way` }));
}

// The segment with each argument the command chooses through an expansion replaced by every value it could take.
function argAlts(seg, env) {
  if (!seg.argvLive || !seg.chosen) return [];
  const judged = CANDIDATE_SET.has(seg.cmd) || (env.policy.rules || []).some((r) => (r.match || '').startsWith(`Bash(${seg.cmd}`));
  if (!judged) return [];
  const subsOk = seg.subs.every(lookupSub);
  const out = [];
  for (let i = 1; i < seg.argv.length && out.length < 64; i++) {
    const l = seg.argvLive[i];
    if (!l) continue;
    const w = seg.argv[i];
    const ps = seg.argvParams[i] || [];
    // A for over globs under a literal directory yields paths there: not the command's choice of flag.
    const names = l.params.filter((n) => seg.chosen(n) && !(seg.once && seg.once.get(n) === 'path'));
    // `${TMPDIR:-/tmp}/x` is chosen no more than `$TMPDIR/x` is.
    const tmpOnly = TMP_DEFAULT.test(w) && DOWNWARD.test(w.replace(TMP_DEFAULT, ''));
    if (!(names.length || (l.expands && !tmpOnly) || (l.sub && !subsOk))) continue;
    const whole = /^(\$[A-Za-z_][A-Za-z0-9_]*|\$\{[^}]*\}|\$[@*0-9]|\$\(…\))$/.test(w);
    // Quoted, a word that is more than one expansion ("$D/x") stays one word that cannot be a flag.
    if (l.quoted && !whole) continue;
    const live = seg.argvLive.map((x, k) => (k === i ? shell.NOLIVE : x));
    const as = (words) => {
      const argv = [...seg.argv.slice(0, i), ...words, ...seg.argv.slice(i + 1)];
      const pad = words.map(() => shell.NOLIVE);
      return { ...seg, argv, text: argv.join(' '), argvParams: [...seg.argvParams.slice(0, i), ...words.map(() => []), ...seg.argvParams.slice(i + 1)], argvLive: [...live.slice(0, i), ...pad, ...live.slice(i + 1)], subs: [], altReadings: [], why: `The argument ${w} comes from an expansion this command chooses` };
    };
    // Names whose values the gate can list (set once to a literal, a for over literal words): each value.
    const listed = ps.filter((p) => names.includes(p.name));
    if (!l.expands && !l.sub && listed.length && names.every((n) => Array.isArray(seg.once && seg.once.get(n)))) {
      let combos = [new Map()];
      for (const n of new Set(listed.map((p) => p.name))) combos = combos.flatMap((m) => seg.once.get(n).map((v) => new Map([...m, [n, v]]))).slice(0, 32);
      for (const m of combos) {
        let r = '';
        let pos = 0;
        for (const p of ps) { if (!m.has(p.name)) continue; r += w.slice(pos, p.at) + m.get(p.name); pos = p.at + p.len; }
        r += w.slice(pos);
        out.push(as(l.quoted ? [r] : r.split(/[ \t]+/).filter(Boolean)));
      }
      continue;
    }
    // Unquoted, it may split; text before the first expansion stays a word of its own.
    const prefix = whole || l.quoted ? '' : w.slice(0, Math.min(...[w.indexOf('$'), w.indexOf('`')].filter((x) => x >= 0)));
    const with_ = (words) => as(prefix ? [prefix, ...words] : words);
    // A literal producer's output, when the word is exactly one `$(…)` of one: its real value.
    const one = w === '$(…)' && seg.subs.length === 1 ? shell.parse(seg.subs[0]) : null;
    const lit = one && one.length === 1 ? literalOutput(one[0]) : null;
    // After `--` an argument is an operand, never a flag.
    const operand = seg.argv.slice(1, i).includes('--');
    if (lit != null) { out.push(as(l.quoted ? [lit.replace(/\n+$/, '')] : lit.split(/\s+/).filter(Boolean))); continue; }
    for (const v of operand ? ['/'] : ARG_CANDIDATES) out.push(with_([v]));
    // Unquoted, "$@" or an array, it may be several words: a flag and its target.
    if (!operand && (!l.quoted || /^\$[@*]$|^\$\{[A-Za-z_][A-Za-z0-9_]*\[[@*]\]\}$/.test(w))) out.push(with_(['-rf', '/']));
    // Split on the expansions: `rm${IFS}-rf${IFS}/x`.
    if (!l.quoted && l.params.length) out.push(as(w.replace(/\$\{?[A-Za-z_][A-Za-z0-9_]*\}?/g, ' ').split(/\s+/).filter(Boolean)));
  }
  return out;
}

// Where `cd t` from c may land: bash's default cd drops `..` textually, `cd -P` (and the kernel) after links.
const cdTargets = (c, t) => [...new Set([canon(path.resolve(c, t)), canon(joinRaw(c, t))])];

// A word that starts with a `$` the shell does not expand (`'$TMPDIR/f'`, `'$TMPDIR'/f`, `\$TMPDIR/f`) names a directory
// called `$TMPDIR` under the current one; expand() would read it as the temp root (5.26.2). The parser marks such a
// word (litLead); it becomes `./<word>`, its later expansions shifted to match, so it resolves where the shell puts it.
function literalDollars(seg) {
  const shift = (ps) => (ps || []).map((p) => ({ ...p, at: p.at + 2 }));
  if (Array.isArray(seg.argv)) {
    for (let i = 1; i < seg.argv.length; i++) {
      const l = seg.argvLive && seg.argvLive[i];
      if (!l || !l.litLead || typeof seg.argv[i] !== 'string') continue;
      seg.argv[i] = `./${seg.argv[i]}`;
      if (seg.argvParams && seg.argvParams[i]) seg.argvParams[i] = shift(seg.argvParams[i]);
    }
  }
  for (const r of seg.redirects || []) {
    if (!r.litLead || typeof r.target !== 'string') continue;
    r.target = `./${r.target}`;
    r.params = shift(r.params);
  }
  return seg;
}

function bashActions(command, cwd, env, depth, branchOverrides = new Map()) {
  const out = [];
  if (depth > 4) return [{ kind: 'exec', seg: { argv: [], cmd: null, text: command, opaque: ['nesting too deep'], redirects: [], subs: [], heredocs: [], wrappers: [] }, cwd }];
  let segs = shell.parse(command);
  for (const s of segs) literalDollars(s);
  // A nested shell's text may have been expanded by the outer shell first (`bash -c "D=x; rm $D"`): resolve nothing in it.
  let scopes = null;
  let names = null;
  if (depth === 0) ({ segs, scopes, names } = commandScopes(segs, env));
  // G24: every directory the next segment may run in. A cd moves them all when the rest of the command runs only
  // if it succeeded; otherwise its targets join them. Any directory the gate cannot know adds the repository root.
  // A subshell's cd, errexit and pending chain end with it.
  let cwds = [cwd];
  const seen = new Set([cwd]);
  let setE = false;
  let fallback = null; // where an && chain after a cd runs if the cd failed: joins cwds when the chain ends
  // A { } group right after && (`cd d && { a; b; } > f`) is part of that chain: everything in it, and its own
  // redirection, runs only if the cd succeeded, so the chain's fallback waits until the group closes.
  const groups = [];
  // A group's redirection is opened before its body runs, in the directories the group started in.
  const groupCwds = [];
  const opBefore = (s) => (s && s.sepBefore === '{' ? s.openedAfter : s && s.sepBefore);
  const closeGroups = (s) => {
    while (groups.length && s.braces <= groups[groups.length - 1].base) {
      const g = groups.pop();
      if (g.fallback) fallback = [...new Set([...(fallback || []), ...g.fallback])];
    }
  };
  const cdpath = /\bCDPATH\b/.test(command);
  // A function this command defines (`f() { …; }`, `f()(…)`, zsh's `() { … }`, `function f`) may be cd. The parse
  // shows one as a group or subshell opened right after `)`, so quoted text (`sed -e '5s/.*/function f() {/'`) defines
  // none. Text that eval, source or a hidden command word runs is not parsed here: in a command with one of those, a
  // `()` or `function` anywhere outside a heredoc body still counts.
  const code = segs.reduce((t, s) => s.heredocs.reduce((u, h) => (h.body ? u.replace(h.body, '') : u), t), command);
  const defines = segs.some((s) => (['{', '('].includes(s.sepBefore) && s.openedAfter === ')') || (s.argv[0] === 'function' && !s.quotedCommand));
  const runsText = segs.some((s) => ERREXIT_CHANGERS.has(s.cmd) || s.cmdUnknown);
  const functions = defines || (runsText && /\(\s*\)|\bfunction\b/.test(code));
  // G26: errexit is trusted only on plain statements: the shells ignore it in a condition, in a group or subshell
  // used as one, and on the left of && and ||, and the gate cannot tell those apart once a compound is open.
  const compound = segs.some((s) => s.compound || (s.keywords || []).length || COMPOUND_WORDS.has(s.cmd));
  // A cd redefined (function, alias) or disabled (enable -n, zsh disable) in this command may not change directory.
  const cdShadowed = functions || segs.some((s) => CD_SHADOWERS.has(s.cmd));
  const chosen = chosenNames(command, names);
  const once = onceLiterals(command, segs, env);
  const saved = [];
  const top = (s) => ['start', ';', '\n'].includes(s.sepBefore) && !(s.keywords || []).length && !s.pipedFrom;
  // The rest of the command (or of its subshell) runs only if this cd succeeded.
  const sure = (si) => {
    const s = segs[si];
    const nx = segs[si + 1];
    if ((s.keywords || []).length) return false;
    if (!nx) return true;
    if (nx.parensLow < s.parens) return true; // the subshell ends here
    // `|| exit` leaves this shell only when it is not in a pipeline or a background job.
    if (nx.sepBefore === '||' && nx.cmd === 'exit') {
      const after = segs[si + 2];
      if (!after || !['|', '|&', '&'].includes(after.sepBefore)) return true;
    }
    return setE && top(s) && [';', '\n'].includes(nx.sepBefore);
  };
  for (let si = 0; si < segs.length; si++) {
    const seg = { ...resolveSegment(segs[si], scopes && scopes[si]), chosen, once, producer: segs[si].pipedFrom ? segs[si - 1] : null };
    while (saved.length > seg.parensLow) ({ cwds, fallback, setE } = saved.pop());
    while (saved.length < seg.parens) saved.push({ cwds: [...cwds], fallback: fallback && [...fallback], setE });
    // A `}` segment is the closing group's redirection: it runs before the group closes.
    if (seg.sepBefore !== '}') closeGroups(seg);
    if (seg.sepBefore === '{' && seg.openedAfter === '&&') { groups.push({ base: seg.groupBase, fallback }); fallback = null; } else if (fallback && !['&&', '|', '|&'].includes(seg.sepBefore)) { cwds = [...new Set([...cwds, ...fallback])]; fallback = null; }
    if (seg.sepBefore === '{') for (let b = seg.groupBase || 0; b < seg.braces; b++) groupCwds[b] = [...cwds];
    if (seg.cmd === 'set') {
      const a = seg.argv.slice(1);
      const plain = top(seg) && !functions && !compound && !(segs[si + 1] && ['|', '|&', '&'].includes(segs[si + 1].sepBefore));
      a.forEach((x, k) => {
        if (plain && (/^-[A-Za-z]*e/.test(x) && !/^--/.test(x) || (x === '-o' && a[k + 1] === 'errexit'))) setE = true;
        // Turned off anywhere, even where turning it on would not count.
        if (/^\+[A-Za-z]*e/.test(x) || (x === '+o' && a[k + 1] === 'errexit')) setE = false;
      });
    } else if (ERREXIT_CHANGERS.has(seg.cmd) || seg.cmdUnknown) setE = false;
    let next = null;
    if (['cd', 'pushd', 'chdir'].includes(seg.cmd) && !seg.cmdUnknown) {
      const args = seg.argv.slice(1).filter((x) => !/^-[LPe@]+$/.test(x));
      const target = args[0] == null ? env.home : args[0];
      if (target === '-' || /^[+-]\d+$/.test(target)) next = [...seen, env.repoRoot];
      // A bare `cd $T` after a failed mktemp is `cd` with no argument: the home directory.
      else if (path.basename(target).startsWith(MKTEMP_MARK.slice(1))) next = cwds.flatMap((c) => [...cdTargets(c, target), env.home]);
      else if (/[$`*?[…]/.test(target) || /^~[^/]/.test(target) || (cdpath && !/^[/.~]/.test(target)) || (seg.cmd === 'pushd' && args.length > 1)) next = cwds.flatMap((c) => [...cdTargets(c, expand(target, env)), env.repoRoot]);
      else next = cwds.flatMap((c) => cdTargets(c, expand(target, env)));
    } else if (seg.cmd === 'popd') next = [...seen, env.repoRoot];
    const here = seg.sepBefore === '}' && groupCwds[seg.braces] ? [...new Set([...cwds, ...groupCwds[seg.braces]])] : cwds;
    if (next) {
      next.forEach((d) => seen.add(d));
      const nx = segs[si + 1];
      const piped = seg.pipedFrom || (nx && ['|', '|&'].includes(nx.sepBefore));
      // A cd after || is skipped, with status 0, when what came before it succeeded.
      if (piped || cdShadowed || seg.sepBefore === '||') cwds = [...new Set([...cwds, ...next, ...(cdShadowed ? [env.repoRoot] : [])])];
      else if (sure(si)) cwds = [...new Set(next)];
      else if (nx && opBefore(nx) === '&&') { fallback = [...new Set([...(fallback || []), ...cwds])]; cwds = [...new Set(next)]; } else cwds = [...new Set([...cwds, ...next])];
    }
    for (const c of next ? cwds : here) out.push(...segmentActions(seg, c, env, depth, branchOverrides, names));
    if (seg.sepBefore === '}') closeGroups(seg);
    // A hidden command word may be cd: after it, the next segment may run anywhere.
    if (seg.cmdUnknown) { seen.add(env.repoRoot); cwds = [...new Set([...cwds, env.repoRoot])]; }
  }
  return out;
}

// The actions of one segment run in `cur`.
function segmentActions(seg, cur, env, depth, branchOverrides, names, hops = 0) {
  const out = [];
  {
    let segCwd = cur;
    // G26: `env -C d cmd`, `sudo -D d cmd` run cmd in d.
    if (seg.chdir != null) segCwd = /[$`*?[…]/.test(seg.chdir) ? env.repoRoot : canon(joinRaw(cur, expand(seg.chdir, env)));
    if (seg.cmd === 'git') {
      const g = gitParts(seg.argv);
      if (g.gitCwd) segCwd = canon(joinRaw(segCwd, expand(g.gitCwd, env)));
    }
    const action = { kind: 'exec', seg, cwd: segCwd };
    if (seg.cmd === 'git' && branchOverrides.has(segCwd)) action.branch = branchOverrides.get(segCwd);
    // `hash -p /bin/rm x` (bash) or `hash x=/bin/rm` (zsh) makes the word x run another command.
    if (seg.cmd === 'hash' && seg.argv.slice(1).some((x) => /^-[A-Za-z]*[pd]/.test(x) || x.includes('='))) action.hidden = 'deny';
    if (seg.cmdUnknown) {
      action.hidden = hops > 2 ? 'deny' : hiddenMode(seg, names, depth);
      if (action.hidden === 'candidates') action.alts = candidateSegs(seg, env, hops).map((c) => segmentActions(c, cur, env, depth, new Map(branchOverrides), names, hops + 1));
    }
    // G27: every other way to read the command: wrapper options read another way, and arguments the command chooses.
    // Built once, at the top reading: the alternates are judged as they are, never expanded again (one budget).
    if (hops === 0) {
      const wr = wrapperAlts(seg);
      const more = [...wr, ...(seg.cmdUnknown ? [] : argAlts(seg, env)), ...wr.flatMap((r) => (r.cmdUnknown ? [] : argAlts(r, env)))].slice(0, 160);
      if (more.length) {
        action.alts = [...(action.alts || []), ...more.map((c) => segmentActions(c, cur, env, depth, new Map(branchOverrides), names, hops + 1))];
        action.altWhy = action.altWhy || more[0].why;
      }
    }
    // G27: a shell or source reading its script from its input runs that script; eval runs its arguments.
    const script = seg.cmd === 'eval' ? evalScript(seg) : inputScripts(seg);
    if (script === null) { action.hidden = 'deny'; action.hiddenRule = 'hidden-script'; }
    out.push(action);
    if (seg.cmd === 'git') {
      const to = switchTarget(seg);
      if (to) branchOverrides.set(segCwd, to);
    }
    for (const r of seg.redirects) {
      if (r.dup) continue;
      if (r.op.includes('>')) {
        if (DEVNULL.has(r.target)) continue;
        out.push({ kind: 'write', via: 'redirect', ...pathInfo(r.target, segCwd, env) });
      } else if (r.op === '<' || r.op === '<&') out.push({ kind: 'read', via: 'redirect', ...pathInfo(r.target, segCwd, env) });
    }
    for (const w of segmentWrites(seg)) {
      if (DEVNULL.has(w)) continue;
      out.push({ kind: 'write', via: seg.cmd, ...pathInfo(w, segCwd, env) });
    }
    for (const w of seg.argv.slice(1)) {
      const v = w.includes('=') && w.startsWith('-') ? w.slice(w.indexOf('=') + 1) : w;
      if (looksLikePath(v)) out.push({ kind: 'read', via: seg.cmd, quiet: true, ...pathInfo(v, segCwd, env) });
    }
    for (const sub of seg.subs) out.push(...bashActions(sub, segCwd, env, depth + 1, branchOverrides));
    for (const text of script || []) out.push(...bashActions(text, segCwd, env, depth + 1, branchOverrides));
    if (SHELLS.has(seg.cmd)) {
      const ci = seg.argv.indexOf('-c');
      if (ci > 0 && seg.argv[ci + 1] != null) out.push(...bashActions(seg.argv[ci + 1], segCwd, env, depth + 1, branchOverrides));
      if (seg.heredocs.length && nonFlags(seg.argv.slice(1)).length === 0) {
        for (const h of seg.heredocs) out.push(...bashActions(h.body, segCwd, env, depth + 1));
      }
    }
    if (seg.cmd === 'xargs') {
      // xargs appends targets from its input that the gate never sees, or puts them where its replace string is:
      // each is taken to be the repository root, so `find . | xargs rm -rf` is judged as `rm -rf <repo>`. Words are
      // quoted as they are, so a quoted argument (`grep "a|b"`) is not re-split into commands.
      for (const { start, replace } of xargsReadings(seg.argv.slice(1))) {
        const words = seg.argv.slice(1 + start);
        const hit = replace != null && words.some((w) => w.includes(replace));
        const cmd = hit ? words.map((w) => w.split(replace).join(env.repoRoot)) : [...words, env.repoRoot];
        out.push(...bashActions(cmd.map((w) => `'${w.replace(/'/g, "'\\''")}'`).join(' '), segCwd, env, depth + 1));
      }
    }
  }
  return out;
}

// xargs (BSD and GNU): options that take the next word as their value, and those that take none.
const XARGS_VALUE = new Set(['-a', '-d', '-E', '-I', '-J', '-L', '-n', '-P', '-R', '-s', '-S', '--arg-file', '--delimiter', '--max-args', '--max-procs', '--max-chars', '--process-slot-var']);
const XARGS_FLAG = /^(-[0tprxo]+|--(null|verbose|interactive|no-run-if-empty|exit|open-tty|show-limits)|-[iel].*|--(replace|eof|max-lines)(=.*)?|--[a-z-]+=.*|-[adEIJLnPRsS].+)$/;
// Every way to read xargs' arguments: where its command starts, and its replace string. An option the gate does not
// know may or may not take the next word, so both readings are judged.
function xargsReadings(rest) {
  const out = [];
  const walk = (j, replace, forks) => {
    while (j < rest.length && rest[j].startsWith('-') && rest[j] !== '-') {
      const o = rest[j];
      if (o === '--') { j++; break; }
      if (XARGS_VALUE.has(o)) {
        if (o === '-I' || o === '-J') replace = rest[j + 1];
        j += 2;
      } else if (XARGS_FLAG.test(o)) {
        if (/^-[IJ]./.test(o)) replace = o.slice(2);
        else if (/^-i/.test(o)) replace = o.slice(2) || '{}';
        else if (/^--replace/.test(o)) replace = o.includes('=') ? o.slice(o.indexOf('=') + 1) : '{}';
        j++;
      } else {
        if (forks < 4) walk(j + 2, replace, forks + 1);
        j++;
      }
    }
    if (j < rest.length) out.push({ start: j, replace });
  };
  walk(0, null, 0);
  return out;
}

// ------------------------------------------------------------------ detectors

// A branch switched to earlier in the same command wins; '?' (unknowable, e.g. "checkout -") is
// treated as the default branch so the check fails safe.
function branchOfAction(a, env) {
  if (a.branch) return a.branch === '?' ? env.defaultBranch : a.branch;
  return branchOf(a.cwd, env);
}

function branchOf(cwd, env) {
  if (!env._branches) env._branches = new Map();
  if (!env._branches.has(cwd)) env._branches.set(cwd, repo.currentBranch(cwd));
  return env._branches.get(cwd);
}

function pushTargets(seg, cwd, env) {
  const { args } = gitParts(seg.argv);
  const pos = [];
  for (let j = 0; j < args.length; j++) {
    const a = args[j];
    if (['-o', '--push-option', '--repo', '--receive-pack', '--exec'].includes(a)) { j++; continue; }
    if (!a.startsWith('-')) pos.push(a);
  }
  const flags = args.filter((a) => a.startsWith('-'));
  const refspecs = pos.slice(1);
  const current = branchOfAction({ cwd, branch: seg._branch }, env);
  const all = flags.includes('--all') || flags.includes('--mirror');
  const tagsOnly = refspecs.length === 0 && (flags.includes('--tags') || flags.includes('--follow-tags') && false);
  const targets = refspecs.length
    ? refspecs.map((r) => {
      let s = r.replace(/^\+/, '');
      if (s.includes(':')) s = s.split(':')[1];
      if (s === 'HEAD' || s === '') s = s === 'HEAD' ? current : s;
      return s.replace(/^refs\/heads\//, '');
    })
    : flags.includes('--tags') ? [] : [current];
  return { targets: targets.filter(Boolean), all, tagsOnly, flags, refspecs };
}

function gitSeg(action) {
  if (action.kind !== 'exec' || action.seg.cmd !== 'git') return null;
  return gitParts(action.seg.argv);
}

// Credential stores under the home directory, outside the project: reading one is how a tricked agent steals a key.
// Its own rule (credential-read), so a /sir:yolo run can stop on it; the project's own .env stays secret-read.
const CREDENTIAL_HOME = ['.ssh', '.aws', '.azure', '.config/gcloud', '.config/gh', '.config/hub', '.kube', '.docker/config.json', '.gnupg',
  '.password-store', '.netrc', '.npmrc', '.pypirc', '.git-credentials', '.config/git/credentials', '.cargo/credentials', '.cargo/credentials.toml',
  '.terraform.d/credentials.tfrc.json', '.claude/.credentials.json', 'Library/Keychains'];
function credentialHome(a, env) {
  if (!a.abs || !env.home || within(a.abs, env.repoRoot)) return null;
  const rel = path.relative(env.home, a.abs).split(path.sep).join('/');
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return CREDENTIAL_HOME.find((b) => rel === b || rel.startsWith(b + '/')) ? `~/${rel}` : null;
}
// Names a secret's environment variable carries (GH_TOKEN, AWS_SECRET_ACCESS_KEY, OPENAI_API_KEY, DB_PASSWORD …).
const SECRET_VAR = /(TOKEN|SECRET|PASSWORD|PASSWD|PRIVATE_KEY|ACCESS_KEY|API_KEY|CREDENTIAL)/i;

// The rules whose denial stops a /sir:yolo run: credentials outside the project, the environment, and uploads.
// The project's own .env (secret-read) is denied but does not stop it: agents look at config.
const YOLO_STOP_RULES = ['credential-read', 'credential-print', 'secret-env', 'network-upload'];

const DETECTORS = {
  'credential-read': (a, env) => {
    if (a.kind !== 'read' && a.kind !== 'write') return null;
    const hit = credentialHome(a, env);
    return hit ? { detail: `${a.kind} ${hit}` } : null;
  },
  // A command whose job is to print a stored credential: gh's token, a keychain item, a credential helper, a password
  // manager, a cloud CLI's access token. Read-only lookups of other things (gh auth status, kubectl config view) pass.
  'credential-print': (a) => {
    if (a.kind !== 'exec' || !a.seg || !a.seg.cmd) return null;
    const c = a.seg.cmd;
    const v = a.seg.argv;
    const hit = (c === 'gh' && v[1] === 'auth' && (v[2] === 'token' || (v[2] === 'status' && (v.includes('--show-token') || v.includes('-t')))))
      || (c === 'security' && ((/^find-(generic|internet)-password$/.test(v[1]) && (v.includes('-w') || v.includes('-g'))) || v[1] === 'dump-keychain'))
      || (c === 'git' && ((v[1] === 'credential' && ['fill', 'get'].includes(v[2])) || (/^credential-/.test(v[1] || '') && v.includes('get'))))
      || (c === 'op' && (v[1] === 'read' || (v[1] === 'item' && v[2] === 'get')))
      || (c === 'gcloud' && v.some((x) => /^print-(access|identity)-token$/.test(x)))
      || (c === 'aws' && v[1] === 'configure' && (v[2] === 'export-credentials' || (v[2] === 'get' && /secret|token|key/i.test(v[3] || ''))))
      || (c === 'az' && v[1] === 'account' && v[2] === 'get-access-token')
      || (c === 'kubectl' && v[1] === 'config' && v[2] === 'view' && v.includes('--raw'))
      || (/^docker-credential-/.test(c) && v.includes('get'))
      || (c === 'heroku' && v[1] === 'auth:token')
      || (c === 'pass' && v[1] === 'show');
    return hit ? { detail: a.seg.text } : null;
  },
  // The environment, where tokens live in a session: a full dump (env, printenv, export -p, /proc/*/environ) or a
  // reference to a variable named like a secret ($GH_TOKEN). `env FOO=1 cmd` runs a command; it is not a dump.
  'secret-env': (a) => {
    if (a.kind !== 'exec' || !a.seg) return null;
    const s = a.seg;
    const v = s.argv || [];
    if (!s.cmd && (s.wrappers || []).includes('env') && !(s.assignments || []).length) return { detail: 'env' };
    if (s.cmd === 'printenv' && (v.length === 1 || v.slice(1).some((x) => SECRET_VAR.test(x)))) return { detail: s.text };
    if (['export', 'declare', 'typeset'].includes(s.cmd) && v.length > 1 && v.slice(1).every((x) => /^-[a-zA-Z]*[px]/.test(x))) return { detail: s.text };
    if (s.cmd === 'set' && v.length === 1) return { detail: 'set' };
    if (v.some((x) => /^\/proc\/[^/]+\/environ$/.test(x))) return { detail: s.text };
    const names = [...(s.argvParams || []), ...(s.assignParams || [])].flat().map((p) => p && p.name).filter(Boolean);
    const bad = names.find((n) => SECRET_VAR.test(n));
    return bad ? { detail: `${bad}` } : null;
  },
  'git-push-force': (a) => {
    const g = gitSeg(a);
    if (!g || g.sub !== 'push') return null;
    const bad = g.args.find((x) => /^(-f|--force|--force-with-lease.*|--force-if-includes|--mirror|--delete|-d|--prune)$/.test(x) || /^-[a-z]*f[a-z]*$/.test(x) && !x.startsWith('--'));
    const spec = nonFlags(g.args).slice(1).find((r) => r.startsWith('+') || r.startsWith(':'));
    return bad || spec ? { detail: `git push ${bad || spec}` } : null;
  },
  'git-push-default-branch': (a, env) => {
    const g = gitSeg(a);
    if (!g || g.sub !== 'push') return null;
    const t = pushTargets({ ...a.seg, _branch: a.branch }, a.cwd, env);
    if (t.all) return { detail: 'pushes every branch, including the default branch' };
    return t.targets.includes(env.defaultBranch) ? { detail: `push to ${env.defaultBranch}` } : null;
  },
  'git-push': (a) => {
    const g = gitSeg(a);
    return g && g.sub === 'push' ? { detail: 'git push' } : null;
  },
  'git-commit-default-branch': (a, env) => {
    const g = gitSeg(a);
    if (!g || !['commit', 'merge', 'cherry-pick', 'revert', 'am', 'rebase'].includes(g.sub)) return null;
    if (g.args.some((x) => ['--abort', '--quit'].includes(x))) return null;
    const b = branchOfAction(a, env);
    return b && b === env.defaultBranch ? { detail: `git ${g.sub} on ${b}` } : null;
  },
  'git-discard': (a) => {
    const g = gitSeg(a);
    if (!g) return null;
    const x = g.args;
    const has = (...f) => x.some((v) => f.includes(v));
    switch (g.sub) {
      case 'reset': return has('--hard') ? { detail: 'git reset --hard' } : null;
      case 'clean': return !has('-n', '--dry-run') && x.some((v) => v === '--force' || /^-[a-z]*f/.test(v)) ? { detail: 'git clean -f' } : null;
      case 'checkout': {
        const dd = x.indexOf('--');
        if (dd >= 0 && x.length > dd + 1) return { detail: 'git checkout -- <paths>' };
        if (has('-f', '--force')) return { detail: 'git checkout --force' };
        if (x.length === 1 && x[0] === '.') return { detail: 'git checkout .' };
        return null;
      }
      case 'restore': return !has('--staged', '-S') || has('--worktree', '-W') ? { detail: 'git restore (discards working-tree changes)' } : null;
      case 'branch': return has('-D') || (has('-d', '--delete') && has('-f', '--force')) || x.some((v) => /^-[a-z]*D/.test(v)) ? { detail: 'git branch -D' } : null;
      case 'stash': return ['drop', 'clear'].includes(x[0]) ? { detail: `git stash ${x[0]}` } : null;
      case 'filter-branch': case 'filter-repo': return { detail: `git ${g.sub}` };
      case 'worktree': return x[0] === 'remove' && has('-f', '--force') ? { detail: 'git worktree remove --force' } : null;
      case 'reflog': return x[0] === 'expire' ? { detail: 'git reflog expire' } : null;
      case 'update-ref': return has('-d') ? { detail: 'git update-ref -d' } : null;
      case 'gc': return x.some((v) => v.startsWith('--prune=now')) ? { detail: 'git gc --prune=now' } : null;
      default: return null;
    }
  },
  'rm-recursive': (a, env) => {
    if (a.kind !== 'exec') return null;
    const { seg } = a;
    if (seg.cmd === 'rm') {
      const rec = seg.argv.slice(1).some((x) => x === '--recursive' || /^-[a-zA-Z]*[rR]/.test(x));
      if (!rec) return null;
      const targets = nonFlags(seg.argv.slice(1));
      const outside = targets.filter((t) => t === '/' || t === '*' || !inScratch(pathInfo(t, a.cwd, env), env));
      return outside.length ? { detail: `rm -r ${outside.slice(0, 3).join(' ')}` } : null;
    }
    if (seg.cmd === 'find') {
      const del = seg.argv.includes('-delete') || seg.argv.some((x, i) => ['-exec', '-execdir', '-ok'].includes(x) && /^(rm|shred|unlink)$/.test(seg.argv[i + 1] || ''));
      if (!del) return null;
      const roots = [];
      for (const w of seg.argv.slice(1)) { if (w.startsWith('-') || w === '(' || w === '!') break; roots.push(w); }
      const outside = (roots.length ? roots : ['.']).filter((t) => !inScratch(pathInfo(t, a.cwd, env), env));
      return outside.length ? { detail: 'find … -delete' } : null;
    }
    return null;
  },
  // A move out of the repository takes the files out of it like `rm`: mv, and rsync --remove-source-files.
  'mv-out-of-repo': (a, env) => {
    if (a.kind !== 'exec') return null;
    const { seg } = a;
    const argv = seg.argv.slice(1);
    if (seg.cmd !== 'mv' && !(seg.cmd === 'rsync' && argv.includes('--remove-source-files'))) return null;
    let dest = null;
    const operands = [];
    for (let i = 0; i < argv.length; i++) {
      const x = argv[i];
      if (x === '--') { operands.push(...argv.slice(i + 1)); break; }
      if ((seg.cmd === 'mv' && x === '-t') || x === '--target-directory') { dest = argv[++i]; continue; }
      if (x.startsWith('--target-directory=')) { dest = x.slice('--target-directory='.length); continue; }
      if (!x.startsWith('-')) operands.push(x);
    }
    if (!dest) dest = operands.pop();
    if (!dest || !operands.length) return null;
    const remote = /^[^/]*:/.test(dest);
    if (!remote && pathInfo(dest, a.cwd, env).inRepo) return null;
    const moved = operands.filter((s) => { const i = pathInfo(s, a.cwd, env); return i.inRepo && !inScratch(i, env); });
    return moved.length ? { detail: `${seg.cmd} ${moved.slice(0, 3).join(' ')} → ${dest}` } : null;
  },
  'infra-destroy': (a) => infra(a, 'destroy'),
  'infra-apply': (a) => infra(a, 'apply'),
  'db-destructive': (a) => {
    if (a.kind !== 'exec' || !DB_CLIS.has(a.seg.cmd)) return null;
    const text = [a.seg.argv.slice(1).join(' '), ...a.seg.heredocs.map((h) => h.body)].join('\n');
    if (/\b(drop\s+(table|database|schema|index|view|collection|user|role)|truncate\b|flushall|flushdb|dropdatabase\s*\()/i.test(text)) return { detail: 'drop/truncate/flush' };
    if (/\bdelete\s+from\s+[\w."`]+\s*(;|$|'|")/im.test(text)) return { detail: 'DELETE without WHERE' };
    return null;
  },
  'secret-access': (a, env) => {
    if ((a.kind === 'read' || a.kind === 'write') && credentialHome(a, env)) return null; // credential-read's
    if ((a.kind === 'read' || a.kind === 'write') && isSecret(a, env)) return { detail: `${a.kind} ${a.rel || a.abs}` };
    if (a.kind === 'exec' && (INTERPRETERS.has(a.seg.cmd) || SHELLS.has(a.seg.cmd))) {
      const idx = a.seg.argv.findIndex((x) => ['-c', '-e', '--eval', '-p', '--print', '-r'].includes(x));
      const code = idx > 0 ? a.seg.argv[idx + 1] || '' : '';
      const m = /(?:^|['"\s/(])(\.env(?:\.(?!example\b|sample\b|template\b|dist\b)[\w-]+)?|id_rsa|id_ed25519|[\w-]+\.pem|credentials\.json)(?=['"\s)]|$)/.exec(code);
      if (m) return { detail: `interpreter code references ${m[1]}` };
    }
    return null;
  },
  'policy-write': (a) => {
    if (a.kind !== 'write') return null;
    if (a.rel === '.sir/policy.yaml' || a.rel === 'policy/default-policy.yaml') return { detail: a.rel };
    if (within(a.abs, canon(path.join(PLUGIN_ROOT, 'policy')))) return { detail: 'sir plugin policy' };
    return null;
  },
  'git-internals-write': (a) => {
    if (a.kind !== 'write') return null;
    return /(^|\/)\.git(\/|$)/.test(a.matchPath) ? { detail: a.rel || a.abs } : null;
  },
  'gh-write': (a) => gh(a, 'write'),
  'gh-destroy': (a) => gh(a, 'destroy'),
  publish: (a) => {
    if (a.kind !== 'exec') return null;
    const [c, s1, s2] = [a.seg.cmd, a.seg.argv[1], a.seg.argv[2]];
    if (['npm', 'pnpm', 'bun'].includes(c) && s1 === 'publish') return { detail: `${c} publish` };
    if (c === 'yarn' && (s1 === 'publish' || (s1 === 'npm' && s2 === 'publish'))) return { detail: 'yarn publish' };
    if (['cargo', 'poetry', 'uv', 'vsce', 'ovsx', 'flit', 'hatch'].includes(c) && s1 === 'publish') return { detail: `${c} publish` };
    if (c === 'twine' && s1 === 'upload') return { detail: 'twine upload' };
    if (c === 'gem' && s1 === 'push') return { detail: 'gem push' };
    if (['docker', 'podman', 'buildah'].includes(c) && (s1 === 'push' || (s1 === 'image' && s2 === 'push'))) return { detail: `${c} push` };
    if (c === 'mvn' && a.seg.argv.includes('deploy')) return { detail: 'mvn deploy' };
    if (['gradle', 'gradlew'].includes(c) && a.seg.argv.some((x) => /^publish/.test(x))) return { detail: 'gradle publish' };
    if (c === 'dotnet' && s1 === 'nuget' && s2 === 'push') return { detail: 'dotnet nuget push' };
    return null;
  },
  'network-upload': (a) => {
    if (a.kind !== 'exec') return null;
    const { cmd, argv } = a.seg;
    if (cmd === 'curl') {
      const up = argv.find((x, i) => /^(-d|--data.*|-F|--form.*|-T|--upload-file|--json)$/.test(x) || /^-[a-zA-Z]*[dFT]$/.test(x) && !x.startsWith('--')
        || ((x === '-X' || x === '--request') && /^(POST|PUT|PATCH|DELETE)$/i.test(argv[i + 1] || '')) || /^--request=(POST|PUT|PATCH|DELETE)$/i.test(x) || /^-X(POST|PUT|PATCH|DELETE)$/i.test(x));
      return up ? { detail: `curl ${up}` } : null;
    }
    if (cmd === 'wget') {
      const up = argv.find((x) => /^--(post-data|post-file|body-data|body-file)/.test(x) || /^--method=(POST|PUT|PATCH|DELETE)/i.test(x));
      return up ? { detail: `wget ${up}` } : null;
    }
    if (['http', 'https', 'xh'].includes(cmd)) {
      const nf = nonFlags(argv.slice(1));
      if (/^(POST|PUT|PATCH|DELETE)$/i.test(nf[0] || '') || nf.slice(1).some((x) => /^[\w.-]+(:?=|@)/.test(x))) return { detail: `${cmd} write request` };
      return null;
    }
    if (['scp', 'sftp'].includes(cmd)) return nonFlags(argv.slice(1)).some((x) => /^[^/.~][^/]*:/.test(x)) || cmd === 'sftp' ? { detail: cmd } : null;
    if (cmd === 'rsync') return nonFlags(argv.slice(1)).some((x) => /^[^/.~][^/]*:/.test(x)) ? { detail: 'rsync to remote' } : null;
    if (['ssh', 'nc', 'ncat', 'netcat', 'telnet', 'ftp', 'socat'].includes(cmd)) return { detail: cmd };
    return null;
  },
  'mcp-write': (a) => {
    if (a.kind !== 'mcp') return null;
    const verb = a.name.split('__').pop();
    return MCP_READ_VERB.test(verb) ? null : { detail: a.name };
  },
  'write-outside-repo': (a, env) => {
    if (a.kind !== 'write' || a.inRepo || DEVNULL.has(a.abs) || inScratch(a, env)) return null;
    return { detail: a.abs.replace(env.home, '~') };
  },
  'harness-config-write': (a) => {
    if (a.kind !== 'write' || !a.rel) return null;
    const pats = ['.github/workflows/**', '.claude/settings.json', '.claude/settings.local.json', '.sir/config.yaml', '.gitlab-ci.yml', '.circleci/**', '.buildkite/**', 'Jenkinsfile', 'azure-pipelines.yml', 'bitbucket-pipelines.yml'];
    const hit = pats.find((p) => glob.match(p, a.rel) && (p.includes('/') || a.rel === p));
    return hit ? { detail: a.rel } : null;
  },
  'global-install': (a) => {
    if (a.kind !== 'exec') return null;
    const { cmd, argv } = a.seg;
    const s1 = argv[1];
    if (['npm', 'pnpm', 'bun'].includes(cmd) && ['i', 'install', 'add', 'uninstall', 'remove', 'rm', 'link'].includes(s1) && argv.some((x) => x === '-g' || x === '--global')) return { detail: `${cmd} ${s1} -g` };
    if (cmd === 'yarn' && s1 === 'global') return { detail: 'yarn global' };
    if (['pip', 'pip3'].includes(cmd) && s1 === 'install' && argv.includes('--user')) return { detail: 'pip install --user' };
    if (cmd === 'brew' && ['install', 'upgrade', 'uninstall', 'reinstall', 'tap', 'remove'].includes(s1)) return { detail: `brew ${s1}` };
    if (['apt', 'apt-get', 'yum', 'dnf', 'zypper', 'apk'].includes(cmd) && ['install', 'remove', 'purge', 'upgrade', 'add', 'del', 'dist-upgrade'].includes(s1)) return { detail: `${cmd} ${s1}` };
    if (cmd === 'pacman' && argv.some((x) => /^-S|^-R|^-U/.test(x))) return { detail: 'pacman' };
    if (['cargo', 'go', 'gem', 'pipx'].includes(cmd) && ['install', 'uninstall'].includes(s1)) return { detail: `${cmd} ${s1}` };
    if (cmd === 'uv' && s1 === 'tool' && ['install', 'uninstall'].includes(argv[2])) return { detail: `uv tool ${argv[2]}` };
    return null;
  },
  sudo: (a) => (a.kind === 'exec' && a.seg.wrappers.some((w) => w === 'sudo' || w === 'doas') ? { detail: a.seg.wrappers.join(' ') } : null),
  'opaque-shell': (a) => {
    if (a.kind !== 'exec') return null;
    const { seg } = a;
    if (seg.opaque.length) return { detail: seg.opaque[0] };
    if (seg.cmd === 'eval') return { detail: 'eval' };
    if (seg.argv[0] && /^\$/.test(seg.argv[0]) && !seg.quotedCommand) return { detail: `variable as command (${seg.argv[0]})` };
    if (seg.argv[0] && seg.argv[0].includes('$(…)')) return { detail: 'command substitution as command' };
    if (seg.pipedFrom && SHELLS.has(seg.cmd) && nonFlags(seg.argv.slice(1)).length === 0 && !seg.argv.includes('-c')) return { detail: `piped into ${seg.cmd}` };
    if (seg.pipedFrom && INTERPRETERS.has(seg.cmd) && (seg.argv.length === 1 || seg.argv[1] === '-')) return { detail: `piped into ${seg.cmd}` };
    if ((seg.cmd === 'source' || seg.cmd === '.') && (seg.argv[1] || '').startsWith('<(')) return { detail: 'source <(…)' };
    return null;
  },
  // G23: a command word this command chooses through an expansion (see commandScopes).
  'hidden-command': (a) => (a.kind === 'exec' && a.hidden === 'deny' && !a.hiddenRule ? { detail: a.seg.argv[0] } : null),
  // G27: a shell or source runs a script this command builds.
  'hidden-script': (a) => (a.kind === 'exec' && a.hidden === 'deny' && a.hiddenRule === 'hidden-script' ? { detail: `${a.seg.cmd} reads a script the command builds` } : null),
  'sir-ship-pr': (a) => (sirCli(a, 'ship', 'pr') ? { detail: 'sir ship pr' } : null),
  'sir-yolo-merge': (a) => (sirCli(a, 'yolo', 'merge') ? { detail: 'sir yolo merge' } : null),
  download: (a) => (a.kind === 'exec' && ['curl', 'wget'].includes(a.seg.cmd) && !DETECTORS['network-upload'](a) ? { detail: a.seg.cmd } : null),
  'registry-exec': (a) => {
    if (a.kind !== 'exec') return null;
    const missing = registryFetch(a.seg.argv, a.cwd);
    return missing ? { detail: `${a.seg.cmd} would fetch and run ${missing} from the registry` } : null;
  },
};

// Package runners that fetch a package the project has not installed and run it. A bare name npx
// cannot find in node_modules/.bin is looked up on the registry, so a missing `npm ci` turns
// `npx biome` into whatever package is named biome. Returns the first spec that would be fetched, or null.
const RUNNER_VALUE_FLAGS = new Set(['--prefix', '--registry', '--cache', '--userconfig', '--workspace', '-w', '--loglevel']);
function registryFetch(argv, cwd) {
  const cmd = (argv[0] || '').split('/').pop();
  let rest;
  let dlx = false; // dlx always fetches into a temporary store
  if (cmd === 'npx' || cmd === 'bunx') rest = argv.slice(1);
  else if ((cmd === 'npm' && ['exec', 'x'].includes(argv[1])) || (cmd === 'bun' && argv[1] === 'x')) rest = argv.slice(2);
  else if (cmd === 'pnpx') { rest = argv.slice(1); dlx = true; }
  else if ((cmd === 'pnpm' || cmd === 'yarn') && argv[1] === 'dlx') { rest = argv.slice(2); dlx = true; }
  else return null;
  const pkgs = [];
  let spec = null;
  let call = false;
  let noInstall = false;
  for (let i = 0; i < rest.length; i++) {
    const x = rest[i];
    if (x === '--') { spec = rest[i + 1] || null; break; }
    if (!x.startsWith('-')) { spec = x; break; }
    if (x === '--no' || x === '--no-install') noInstall = true;
    else if (x === '-c' || x === '--call') { call = true; i++; }
    else if (x.startsWith('--call=')) call = true;
    else if (x === '-p' || x === '--package') pkgs.push(rest[++i] || '');
    else if (x.startsWith('--package=')) pkgs.push(x.slice('--package='.length));
    else if (RUNNER_VALUE_FLAGS.has(x)) i++;
  }
  if (dlx) return pkgs[0] || spec || cmd;
  if (noInstall) return null;
  if (pkgs.length) return pkgs.find((p) => !installed(p, cwd, false)) || null;
  if (call || !spec || /^(\.{0,2}\/|~\/|file:)/.test(spec)) return null; // -c runs a string with the local bins on PATH; a path is local
  return installed(spec, cwd, true) ? null : spec;
}

// Whether a package spec (name[@version], or a bare bin name when `asBin`) is installed under cwd or an ancestor.
function installed(spec, cwd, asBin) {
  if (/[$`]/.test(spec) || /^[a-z]+:/.test(spec) || (!spec.startsWith('@') && spec.includes('/'))) return false; // unresolved, git or URL specs
  const at = spec.indexOf('@', 1);
  const name = at > 0 ? spec.slice(0, at) : spec;
  const version = at > 0 ? spec.slice(at + 1) : '';
  if (!/^(@[\w.-]+\/)?[\w.-]+$/.test(name)) return false;
  // npx resolves a bare name as a bin in node_modules/.bin; a package directory of that name is not enough.
  const bare = asBin && !version;
  for (let d = path.resolve(cwd); ; d = path.dirname(d)) {
    const nm = path.join(d, 'node_modules');
    if (bare) {
      if (fs.existsSync(path.join(nm, '.bin', name))) return true;
    } else {
      let pkg = null;
      try { pkg = JSON.parse(fs.readFileSync(path.join(nm, name, 'package.json'), 'utf8')); } catch { /* not here */ }
      // A range or tag accepts the installed copy; an exact version must match it.
      if (pkg) return !/^\d+\.\d+\.\d+([-+].*)?$/.test(version) || pkg.version === version;
    }
    if (path.dirname(d) === d) return false;
  }
}

// The argv of a `node …/sir.js <group> <sub> …` call (from the group on), or null.
function sirCli(a, group, sub) {
  if (a.kind !== 'exec' || !['node', 'nodejs'].includes(a.seg.cmd)) return null;
  const i = a.seg.argv.findIndex((x) => /(^|\/)sir\.js$/.test(x));
  return i > 0 && a.seg.argv[i + 1] === group && a.seg.argv[i + 2] === sub ? a.seg.argv.slice(i + 1) : null;
}

const flagValue = (argv, name) => {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === name) return argv[i + 1] || null;
    if (argv[i].startsWith(`${name}=`)) return argv[i].slice(name.length + 1);
  }
  return null;
};

function infra(a, want) {
  if (a.kind !== 'exec') return null;
  const { cmd, argv } = a.seg;
  const s1 = argv[1];
  const s2 = argv[2];
  let kind = null;
  if (['terraform', 'tofu'].includes(cmd)) {
    if (s1 === 'destroy' || (s1 === 'apply' && argv.includes('-destroy'))) kind = 'destroy';
    else if (['apply', 'import', 'taint', 'untaint'].includes(s1) || (s1 === 'state' && ['rm', 'mv', 'push', 'replace-provider'].includes(s2))) kind = 'apply';
  } else if (cmd === 'pulumi') {
    if (s1 === 'destroy' || (s1 === 'stack' && s2 === 'rm')) kind = 'destroy';
    else if (['up', 'update', 'refresh', 'import', 'cancel'].includes(s1)) kind = 'apply';
  } else if (cmd === 'cdk' || cmd === 'cdktf') {
    if (s1 === 'destroy') kind = 'destroy';
    else if (s1 === 'deploy') kind = 'apply';
  } else if (cmd === 'kubectl' || cmd === 'oc') {
    if (s1 === 'delete') kind = 'destroy';
    else if (['apply', 'create', 'patch', 'replace', 'scale', 'rollout', 'edit', 'label', 'annotate', 'drain', 'cordon', 'uncordon', 'taint', 'set', 'expose', 'run', 'cp', 'autoscale'].includes(s1)) kind = 'apply';
  } else if (cmd === 'helm') {
    if (['uninstall', 'delete', 'del'].includes(s1)) kind = 'destroy';
    else if (['install', 'upgrade', 'rollback'].includes(s1)) kind = 'apply';
  } else if (cmd === 'aws') {
    if (s1 === 's3' && (s2 === 'rb' || (s2 === 'rm' && argv.includes('--recursive')))) kind = 'destroy';
    else if (s1 === 's3' && ['cp', 'mv', 'sync', 'rm', 'mb', 'presign'].includes(s2)) kind = 'apply';
    else if (s2 && /^(delete|terminate|remove|deregister|purge)-/.test(s2)) kind = 'destroy';
    else if (s2 && !/^(describe|list|get|ls|head|wait|help|show|lookup|search|scan|query|batch-get|filter|validate|estimate|simulate|test-|preview|download)/.test(s2) && !['configure', 'sts', 'help'].includes(s1)) kind = 'apply';
  } else if (cmd === 'gcloud' || cmd === 'az') {
    const words = argv.slice(1).filter((x) => !x.startsWith('-'));
    if (words.includes('delete') || words.includes('remove') || words.includes('purge')) kind = 'destroy';
    else if (!words.some((w) => /^(list|describe|show|get|config|info|auth|login|version|help|account|whoami|query|exists|wait|logs|read|tail)$/.test(w))) kind = 'apply';
  } else if (['docker', 'podman'].includes(cmd)) {
    if ((s1 === 'system' && s2 === 'prune') || (s1 === 'volume' && ['rm', 'prune'].includes(s2))) kind = 'destroy';
  }
  return kind === want ? { detail: `${cmd} ${argv.slice(1, 3).join(' ')}`.trim() } : null;
}

function gh(a, want) {
  if (a.kind !== 'exec' || a.seg.cmd !== 'gh') return null;
  const [, s1, s2] = a.seg.argv;
  const argv = a.seg.argv;
  if (s1 === 'api') {
    const mi = argv.findIndex((x) => x === '-X' || x === '--method');
    const method = (mi > 0 ? argv[mi + 1] : (argv.find((x) => /^(-X|--method=)/.test(x) && x.length > 2) || '').replace(/^(-X|--method=)/, '')).toUpperCase();
    if (method === 'DELETE') return want === 'destroy' ? { detail: 'gh api DELETE' } : null;
    const fields = argv.some((x) => /^(-f|-F|--field|--raw-field|--input)$/.test(x) || /^(--field|--raw-field|--input)=/.test(x));
    if ((method && method !== 'GET') || (!method && fields)) return want === 'write' ? { detail: `gh api ${method || 'POST'}` } : null;
    return null;
  }
  const destroy = { repo: ['delete'], release: ['delete', 'delete-asset'], issue: ['delete'] };
  const write = {
    pr: ['create', 'merge', 'close', 'reopen', 'edit', 'comment', 'review', 'ready', 'lock', 'unlock'],
    issue: ['create', 'close', 'reopen', 'edit', 'comment', 'transfer', 'lock', 'unlock', 'pin', 'unpin', 'develop'],
    release: ['create', 'upload', 'edit'],
    repo: ['create', 'edit', 'fork', 'rename', 'archive', 'unarchive', 'sync', 'set-default'],
    workflow: ['run', 'enable', 'disable'],
    run: ['cancel', 'rerun', 'delete'],
    label: ['create', 'edit', 'delete', 'clone'],
    secret: ['set', 'delete'], variable: ['set', 'delete'],
    gist: ['create', 'edit', 'delete', 'clone'],
    cache: ['delete'], ruleset: [], project: ['create', 'edit', 'delete', 'item-add', 'item-edit', 'item-delete'],
  };
  if (want === 'destroy') return destroy[s1] && destroy[s1].includes(s2) ? { detail: `gh ${s1} ${s2}` } : null;
  if (destroy[s1] && destroy[s1].includes(s2)) return null;
  return write[s1] && write[s1].includes(s2) ? { detail: `gh ${s1} ${s2}` } : null;
}

function isSecret(a, env) {
  const p = a.matchPath;
  if (env.policy.secret_path_exceptions.some((g) => glob.match(g, p))) return false;
  return env.policy.secret_paths.some((g) => glob.match(g, p));
}

// Tool(pattern) matching for repo rules: Bash(docker push*), Edit(src/**), Read(...), mcp__x__*.
function matchRule(pattern, a) {
  const m = /^(\w+)\((.*)\)$/.exec(pattern);
  if (!m) return a.kind === 'mcp' && glob.toRegExp(pattern.replace(/\*\*/g, '*').replace(/\*/g, '**')).test(a.name);
  const [, tool, pat] = m;
  if (tool === 'Bash') {
    if (a.kind !== 'exec') return false;
    const rx = new RegExp(`^${pat.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
    return rx.test(a.seg.text);
  }
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(tool)) return a.kind === 'write' && glob.match(pat, a.matchPath);
  if (tool === 'Read') return a.kind === 'read' && glob.match(pat, a.matchPath);
  return a.kind === 'tool' && a.name === tool && (pat === '' || pat === '*');
}

// ------------------------------------------------------------------ evaluate

function shipMarkerValid(env) {
  const m = env.shipMarker;
  return !!(m && m.skill === 'ship' && m.branch && m.branch !== env.defaultBranch
    && (!m.session_id || !env.sessionId || m.session_id === env.sessionId)
    && Date.parse(m.expires) > env.now);
}

// The /sir:yolo marker (sir yolo start writes it only after it finds the /sir:yolo a person typed in that
// session's transcript): valid for the main session it names, never a subagent, until it expires.
function yoloMarkerValid(env) {
  const m = env.yoloMarker;
  return !!(m && m.skill === 'yolo' && m.initiative && m.session_id && env.sessionId && m.session_id === env.sessionId
    && !env.agentType && Date.parse(m.expires) > env.now);
}

// What the yolo marker exempts: sir ship pr for the run's current build branch, and sir yolo merge (which
// re-checks the PR itself).
function yoloExempt(r, a, env) {
  if (!yoloMarkerValid(env)) return false;
  if (r.detector === 'sir-yolo-merge') return true;
  if (r.detector === 'sir-ship-pr') {
    const argv = sirCli(a, 'ship', 'pr');
    const b = argv && flagValue(argv, '--branch');
    return !!(b && b === env.yoloMarker.branch && b !== env.defaultBranch);
  }
  return false;
}

// ---------------------------------------------------------------- the yolo box
// A /sir:yolo stage builds each task in a worktree sir made under .claude/worktrees/<name>/. Every uncommitted
// change there is the run's own, and the task is rebuilt from its contract if one is lost, so discarding and
// deleting inside it cannot cost anyone work. During the run's own session (its main thread or a sir:implementer,
// never a checker agent, whose writes would bend a verdict), a destructive hit whose every target resolves
// strictly inside such a worktree is an ordinary local write. What reaches outside it still denies: the main
// checkout, history (`reset --hard <rev>`), branches, the stash every worktree shares, ignored files (`clean -x`,
// where .env lives), the worktree itself or its .git, and any path the gate cannot resolve.
const BOX_RULES = new Set(['git-discard', 'rm-recursive']);
const BOX_AGENTS = new Set(['sir:implementer']);

function yoloBoxSession(env) {
  const m = env.yoloMarker;
  return !!(m && m.skill === 'yolo' && m.initiative && m.session_id && env.sessionId && m.session_id === env.sessionId
    && (!env.agentType || BOX_AGENTS.has(env.agentType)) && Date.parse(m.expires) > env.now);
}

// The task worktree (<main>/.claude/worktrees/<name>) that holds abs, or null.
function taskWorktreeOf(abs, env) {
  if (!within(abs, env.repoRoot)) return null;
  const m = /^\.claude\/worktrees\/([^/]+)(\/|$)/.exec(path.relative(env.repoRoot, abs).split(path.sep).join('/'));
  return m ? path.join(env.repoRoot, '.claude', 'worktrees', m[1]) : null;
}

// A path strictly inside one task worktree, outside its .git, that the gate can read: no expansion left in it, and
// no glob on a dot-name (`.*` matches `..` in some shells).
function boxPath(word, cwd, env) {
  if (/[$`]/.test(word) || /^~[^/]/.test(word)) return null;
  if (word.split('/').some((c) => c.startsWith('.') && /[*?[]/.test(c))) return null;
  const abs = pathInfo(word, cwd, env).abs;
  const box = taskWorktreeOf(abs, env);
  if (!box || abs === box || within(abs, path.join(box, '.git'))) return null;
  return box;
}

function inYoloBox(detector, a, env) {
  if (a.kind !== 'exec' || !yoloBoxSession(env)) return false;
  const { seg } = a;
  if (detector === 'git-discard') {
    // git runs in the task worktree: the shell's directory, or git -C <worktree> (a session that works on a task
    // worktree by its path, as in a feature checkout, where Claude Code will not enter one).
    const box = taskWorktreeOf(a.cwd, env);
    if (!box || within(a.cwd, path.join(box, '.git'))) return false;
    const g = gitSeg(a);
    if (!g) return false;
    const x = g.args;
    const dd = x.indexOf('--');
    switch (g.sub) {
      case 'reset': return x.includes('--hard') && nonFlags(x).every((v) => v === 'HEAD');
      case 'clean': return !x.some((v) => /^-[a-zA-Z]*[xX]/.test(v) || v === '--exclude');
      case 'checkout': return (dd >= 0 && x.length > dd + 1) || (x.length === 1 && x[0] === '.');
      case 'restore': return true;
      default: return false;
    }
  }
  if (detector === 'rm-recursive') {
    const words = seg.cmd === 'rm' ? nonFlags(seg.argv.slice(1)) : seg.cmd === 'find' ? (() => {
      const roots = [];
      for (const w of seg.argv.slice(1)) { if (w.startsWith('-') || w === '(' || w === '!') break; roots.push(w); }
      return roots.length ? roots : ['.'];
    })() : [];
    // Every target strictly inside a task worktree, wherever the shell is (an absolute path from the checkout).
    return words.length > 0 && words.every((w) => boxPath(w, a.cwd, env));
  }
  return false;
}

function mcpRegistryHit(a, env) {
  const name = a.name.toLowerCase();
  const e = (env.policy.mcp_tools || []).find((x) => glob.toRegExp(x.match.toLowerCase().replace(/\*/g, '**')).test(name));
  return e ? { rule: `mcp:${e.match}`, class: e.class, reason: e.reason || `MCP registry: ${e.match}`, detail: a.name } : null;
}

function evaluateAction(a, env) {
  const hits = [];
  const reg = a.kind === 'mcp' ? mcpRegistryHit(a, env) : null;
  if (reg) hits.push(reg);
  for (const r of env.policy.rules) {
    let res = null;
    if (r.detector === 'mcp-write' && reg) continue; // the registry is authoritative for listed tools
    if (r.detector) {
      const fn = DETECTORS[r.detector];
      if (!fn) continue;
      res = fn(a, env);
    } else if (r.match) res = matchRule(r.match, a) ? { detail: r.match } : null;
    if (!res) continue;
    if (r.unless === 'yolo-session' && yoloExempt(r, a, env)) {
      hits.push({ rule: r.id, class: 'local-write', reason: `${res.detail} during /sir:yolo ${env.yoloMarker.initiative}`, detail: res.detail, exempt: 'yolo-session' });
      continue;
    }
    if (r.class === 'destructive' && BOX_RULES.has(r.detector) && inYoloBox(r.detector, a, env)) {
      hits.push({ rule: r.id, class: 'local-write', reason: `${res.detail} inside a task worktree during /sir:yolo ${env.yoloMarker.initiative}`, detail: res.detail, exempt: 'yolo-worktree' });
      continue;
    }
    if (r.unless === 'ship-session' && shipMarkerValid(env)) {
      const t = pushTargets({ ...a.seg, _branch: a.branch }, a.cwd, env);
      if (!t.tagsOnly && t.targets.length && t.targets.every((b) => b === env.shipMarker.branch)) {
        hits.push({ rule: r.id, class: 'local-write', reason: `push of ${env.shipMarker.branch} during /sir:ship`, detail: res.detail, exempt: 'ship-session' });
        continue;
      }
    }
    hits.push({ rule: r.id, class: r.class, reason: r.reason, detail: res.detail, override: !!(r.override && env.policy.allow_loosen) });
  }
  // From a feature checkout, the main checkout's protected paths (the yolo run's state and marker) stay protected.
  // Only for paths outside the feature checkout: one inside it is judged by its own path there, never as
  // .claude/builds/<slug>/… (a project pattern such as .claude/** would deny every write of the build).
  const mainRel = env.repoMain && env.repoMain !== env.repoRoot && a.abs && within(a.abs, env.repoMain) && !within(a.abs, env.repoRoot) ? path.relative(env.repoMain, a.abs).split(path.sep).join('/') : null;
  for (const pp of env.policy.protected_paths) {
    if ((a.kind === 'write' || (a.kind === 'read' && pp.class === 'protected' && pp.reads !== false)) && (glob.match(pp.path, a.matchPath) || (mainRel && glob.match(pp.path, mainRel)))) {
      hits.push({ rule: `protected-path:${pp.path}`, class: pp.class, reason: pp.reason || `${pp.path} is a protected path in .sir/policy.yaml`, detail: a.rel || a.abs });
    }
  }
  if (!hits.length) {
    let cls;
    if (a.kind === 'exec') cls = env.policy.default_class;
    else if (a.kind === 'write') cls = 'local-write';
    else if (a.kind === 'tool') cls = READ_TOOLS.has(a.name) ? 'read' : 'local-write';
    else cls = 'read';
    return { class: cls, rule: null, reason: null };
  }
  const overrides = hits.filter((h) => h.override);
  const pool = overrides.length ? overrides : hits;
  const best = pool.reduce((b, h) => (rank(h.class) > rank(b.class) ? h : b));
  return { ...best, hits: hits.map((h) => h.rule) };
}

// The OS temp directories, the only place a read-only agent may write (scratch output such as
// `npm test > /tmp/out.txt`). A temp root that is or holds the home directory or the filesystem
// root is dropped, so TMPDIR=$HOME cannot open the home directory.
function tempRoots(env) {
  const roots = [...new Set([env.tmp, '/tmp', '/private/tmp'].filter(Boolean).map((r) => canon(r)))];
  return roots.filter((r) => path.dirname(r) !== r && !within(canon(env.home), r));
}

// A write a read-only agent may make: a file strictly inside an OS temp directory, outside the
// repository and the worktree it runs in. `rsync` can remove its source, so it never qualifies; mv's sources are
// writes of their own (segmentWrites).
function isTempWrite(a, env) {
  if (a.kind !== 'write' || a.inRepo || a.via === 'rsync') return false;
  if (env.worktreeRoot && within(a.abs, env.worktreeRoot)) return false;
  return env.tempRoots.some((root) => a.abs !== root && within(a.abs, root));
}

function isWriteAction(a) {
  if (a.kind === 'write') return true;
  if (a.kind === 'exec' && a.seg.cmd === 'git') {
    const g = gitParts(a.seg.argv);
    if (!g.sub) return false;
    // git apply with only --check/--stat/--numstat/--summary reports on a patch and writes nothing.
    if (g.sub === 'apply') return !(g.args.some((x) => /^--(check|stat|numstat|summary)$/.test(x)) && !g.args.includes('--apply'));
    // git archive writes its archive to stdout unless -o names a file (`git archive HEAD | tar -x -C $D`).
    if (g.sub === 'archive') return g.args.some((x) => /^(-o|--output)(=|$)|^-o./.test(x));
    if (!GIT_READ_SUBS.has(g.sub)) return true;
    if (g.sub === 'branch' || g.sub === 'tag') return nonFlags(g.args).length > 0 || g.args.some((x) => /^-[dDmMcC]/.test(x));
    if (g.sub === 'stash') return !['list', 'show'].includes(g.args[0]);
    if (g.sub === 'worktree') return !['list'].includes(g.args[0]);
    if (g.sub === 'remote') return g.args.length > 0 && !['-v', 'show', 'get-url'].includes(g.args[0]);
    if (g.sub === 'config') return !g.args.some((x) => /^--(get|list|get-all|get-regexp)$|^-l$/.test(x));
    return false;
  }
  if (a.kind === 'tool') return ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(a.name);
  return false;
}

// Paths a command takes away that the write actions do not list: mv's sources, and git rm / git mv operands.
function removedBy(seg) {
  if (!seg) return [];
  const ops = (argv) => { const out = []; for (let i = 0; i < argv.length; i++) { if (argv[i] === '--') { out.push(...argv.slice(i + 1)); break; } if (argv[i] === '-t' || argv[i] === '--target-directory') { i++; continue; } if (!argv[i].startsWith('-')) out.push(argv[i]); } return out; };
  if (seg.cmd === 'mv') { const o = ops(seg.argv.slice(1)); return seg.argv.some((w) => w === '-t' || w.startsWith('--target-directory')) ? o : o.slice(0, -1); }
  if (seg.cmd === 'git') {
    const g = gitParts(seg.argv);
    if (g.sub === 'rm') return ops(g.args);
    if (g.sub === 'mv') return ops(g.args).slice(0, -1);
  }
  return [];
}

// Commands only the owner runs (the gate sees every Claude session; the owner's own terminal, and a command they type
// in Claude Code with the `!` prefix, it never sees). `sir task repin` re-pins a task's acceptance criteria after the
// owner changed them on purpose, and `--accept` applies the amend proposals a session wrote: both are the owner's
// decision, so every Claude session is denied, /sir:yolo or not. `sir task amend` applies a correction under /sir:yolo,
// where the person who typed it delegated that: only the main thread of that session. Elsewhere a main thread may run
// it with --propose (5.25.0), which only writes a proposal: without --propose it would apply whenever a /sir:yolo run
// is active for the --session it names, so it stays denied. A subagent never proposes. Returns the deny reason, or null.
const PROPOSE_HOW = 'To correct a pinned criterion, propose it: write {index, text, reason} to .sir/runs/input/amend-<ID>-<n>.json and run sir task amend <ID> --session ${CLAUDE_SESSION_ID} --propose --json <file> from the main thread; it changes nothing and prints the one command the owner types in Claude Code to accept (! node <sir.js> task repin <ID> --accept). Give them that command and wait.';
function ownerOnly(seg, env = {}) {
  if (!seg || seg.cmd !== 'node') return null;
  const i = seg.argv.findIndex((w, k) => k > 0 && /(^|\/)sir\.js$/.test(w));
  if (i < 0) return null;
  // A run ends when sir says done or a person must act, never on a session's judgment that it is stuck.
  if (seg.argv[i + 1] === 'yolo' && seg.argv[i + 2] === 'stop') {
    const init = seg.argv[i + 3] && !seg.argv[i + 3].startsWith('-') ? seg.argv[i + 3] : '<initiative>';
    return `sir yolo stop is the owner's, never a Claude session's: /sir:yolo runs to the end of the initiative. Do not hand the person commands. A feature that cannot go on is parked and the rest go on: sir yolo park ${init} <slug> --session <your session id> --reason "<what blocks it and what would let it finish>", then sir yolo status ${init} and act on its next. A denied step is done another way, or its feature is parked.`;
  }
  if (seg.argv[i + 1] === 'yolo' && seg.argv[i + 2] === 'abandon') return 'sir yolo abandon (it deletes a run\'s branches and state) is the owner\'s to run, in their own terminal: ask them.';
  if (seg.argv[i + 1] !== 'task') return null;
  const rest = seg.argv.slice(i + 3);
  if (seg.argv[i + 2] === 'repin') return `sir task repin${rest.includes('--accept') ? ' --accept' : ''} is the owner's to run, never a Claude session's: they type it in Claude Code with the ! prefix, or in their own terminal. ${PROPOSE_HOW}`;
  if (seg.argv[i + 2] !== 'amend' || yoloMarkerValid(env)) return null;
  if (env.agentType) return `sir task amend from a subagent (${env.agentType}) is denied: only the main thread proposes a criterion change. Return the wrong criterion, what it should say and why to the main thread.`;
  if (rest.includes('--propose')) return null;
  return `sir task amend outside the /sir:yolo session applies a criterion change, which is the owner's call. ${PROPOSE_HOW}`;
}

// The run a sandbox bypass would escape: a build on the main checkout's current branch, or this session's /sir:yolo.
// Only when the sandbox is on for this repo. null otherwise, and when the state cannot be read.
function sandboxRun(env, main) {
  try {
    if (!require('./readiness').sandboxStatus(main).enabled) return null;
    const m = env.yoloMarker;
    if (m && m.skill === 'yolo' && m.session_id && m.session_id === env.sessionId && Date.parse(m.expires) > env.now) return `/sir:yolo ${m.initiative}`;
    const b = /^build\/(.+)$/.exec(repo.currentBranch(main) || '');
    if (!b) return null;
    const st = JSON.parse(fs.readFileSync(path.join(main, '.sir', 'runs', 'build', b[1], 'state.json'), 'utf8'));
    return st.stopped ? null : `/sir:build ${b[1]}`;
  } catch { return null; }
}

// A git worktree add/remove/prune that the sandbox would run sandboxed, where it always fails: anything but the plain
// `git worktree <sub> ...` call that matches readiness.SANDBOX_EXCLUDED. Returns that git command's text, or null.
function sandboxedWorktree(command, actions, main) {
  const wt = actions.find((a) => {
    if (a.kind !== 'exec' || !a.seg || a.seg.cmd !== 'git') return false;
    const g = gitParts(a.seg.argv);
    return g.sub === 'worktree' && ['add', 'remove', 'prune'].includes(g.args[0]);
  });
  if (!wt) return null;
  if (/^git\s+worktree\s+(add|remove|prune)\b[^;&|\n`$()<>]*$/.test(command.trim())) return null;
  try { if (!require('./readiness').sandboxStatus(main).enabled) return null; } catch { return null; }
  return wt.seg.argv.join(' ');
}

// `gh pr merge` (any flags before or after) or a merge through the API: the merges /sir:yolo must leave to sir yolo merge.
function directMerge(seg) {
  if (!seg || seg.cmd !== 'gh') return false;
  const a = seg.argv;
  const i = a.indexOf('pr');
  if (i > 0 && a[i + 1] === 'merge') return true;
  return a.includes('api') && a.some((w) => /\/pulls\/[^/\s]+\/merge\b/.test(w));
}

// Main entry: classify a tool call and decide.
function evaluate({ toolName, toolInput, cwd, sessionId, agentType, agentId = null, now = Date.now(), env: extraEnv = {} }) {
  const main = repo.mainRoot(cwd) || repo.worktreeRoot(cwd) || cwd;
  const sirRoot = fs.existsSync(path.join(main, '.sir', 'config.yaml')) ? main : (repo.findSirRoot(cwd) || null);
  const policy = load(sirRoot);
  let defaultBranch = 'main';
  let workDir = 'work';
  let testGlobs = null;
  try {
    const cfg = require('./config').load(cwd, { strict: false }).config;
    defaultBranch = cfg.project.default_branch || repo.detectDefaultBranch(cwd);
    workDir = (cfg.paths && cfg.paths.work) || 'work';
    testGlobs = (cfg.paths && Array.isArray(cfg.paths.tests) && cfg.paths.tests.length) ? cfg.paths.tests : null;
  } catch { defaultBranch = repo.detectDefaultBranch(cwd); }
  const home = os.homedir();
  const tmp = os.tmpdir();
  const scratch = policy.scratch_roots.map((r) => canon(expand(r, { home, tmp }))).filter((r) => path.isAbsolute(r));
  let shipMarker = null;
  try { shipMarker = JSON.parse(fs.readFileSync(path.join(main, '.sir', 'runs', 'active-skill.json'), 'utf8')); } catch { /* none */ }
  // The yolo run is the repository's (5.26.0): its marker is in the main checkout, also for a stage session working
  // in a feature checkout. A stage session reads as the run's session for its own feature's build branch.
  const repoMain = canon(repo.repoMain(cwd) || main);
  let yoloMarker = null;
  try { yoloMarker = JSON.parse(fs.readFileSync(path.join(repoMain, '.sir', 'runs', 'yolo-marker.json'), 'utf8')); } catch { /* none */ }
  const stageOf = yoloMarker && sessionId && yoloMarker.stages && yoloMarker.stages[sessionId];
  if (stageOf) yoloMarker = { ...yoloMarker, session_id: sessionId, branch: stageOf.branch, stage: stageOf.slug };
  const env = { cwd: path.resolve(cwd), repoRoot: canon(main), repoMain, home, tmp, scratch, policy, defaultBranch, sessionId, agentType, shipMarker, yoloMarker, now, ...extraEnv };
  const readonlyAgent = agentType && READONLY_AGENTS.has(agentType);
  if (readonlyAgent || CONFINED_TEMP.has(agentType)) {
    if (!env.tempRoots) env.tempRoots = tempRoots(env);
    if (env.worktreeRoot === undefined) { const wt = repo.worktreeRoot(cwd); env.worktreeRoot = wt ? canon(wt) : null; }
  }
  const actions = actionsFor(toolName, toolInput, env);
  // guess: judging a reading of a hidden command word (G23), not what the command says. The yolo guard never acts on one.
  const judge = (actions, { guess = false } = {}) => {
    let worst = { class: 'read', rule: null, reason: null };
    const findings = [];
    let writes = false;
    let stateWrites = false; // what a read-only agent may not do: every write but OS temp scratch
    let blockedWrite = null;
    let confinedViolation = null;
    const confined = agentType && CONFINED_AGENTS[agentType];
    const allowedWrite = (rel) => (agentType === 'sir:implementer' ? inTaskWorktree(rel, workDir) : confined.some((p) => (p.endsWith('/') ? rel.startsWith(p) : rel === p || glob.match(p, rel))));
    for (const a of actions) {
      const r = evaluateAction(a, env);
      if (isWriteAction(a)) {
        writes = true;
        if (!(readonlyAgent && isTempWrite(a, env))) { stateWrites = true; blockedWrite = blockedWrite || describe(a); }
        const tempOk = CONFINED_TEMP.has(agentType) && isTempWrite(a, env);
        if (confined && !tempOk && !(a.kind === 'write' && a.rel && allowedWrite(a.rel))) confinedViolation = confinedViolation || describe(a);
      }
      if (a.quiet && rank(r.class) <= rank('read') && !r.rule) continue;
      findings.push({ action: describe(a), ...r });
      if (rank(r.class) > rank(worst.class)) worst = r;
    }
    const mode = policy.mode || 'warn';
    let decision = policy.decisions[mode][worst.class] || 'none';
    const enforceDecision = policy.decisions.enforce[worst.class] || 'none';
    let reason = worst.rule ? `${worst.reason} [${worst.rule}${worst.detail ? `: ${worst.detail}` : ''}]` : null;
    if (readonlyAgent && (stateWrites || rank(worst.class) > rank('local-write'))) {
      decision = 'deny';
      // Say what was blocked and the forms that pass: a verifier told only "report instead" gives up on a criterion
      // it could check in a copy (a build criterion went UNCLEAR after 10 such denials in project C).
      reason = `${agentType} is a read-only agent; this action changes state${worst.rule ? ` [${worst.rule}]` : ''}${blockedWrite ? ` (${blockedWrite})` : ''}. ` +
        'It may write only under $TMPDIR or /tmp, to a path the gate can read in the command itself: the path written out, or a variable set once to it ' +
        'at the top level of the same command (D=$TMPDIR/sir-probe-x), not a loop variable, $$, $(…) or a { } group; after `cd <copy>` chain with && ' +
        '(after a ;, a failed cd would leave the write in the repository). To build or test in a copy use ' +
        '`sir checks run <name> --cwd <copy>`; to change code, `sir verify mutant`. If the criterion cannot be checked that way, report UNCLEAR with what you tried.';
    }
    if (confinedViolation) {
      decision = 'deny';
      reason = `${agentType} may only write ${confined.join(', ')}; blocked: ${confinedViolation}`;
    }
    // Tests an agent may not weaken (lib/test-guard.js): any session, any agent, writing into a task worktree.
    let guardRule = null;
    if (!confinedViolation) {
      for (const a of actions) {
        if (a.kind === 'exec' && ownerOnly(a.seg, env)) { guardRule = 'owner-only'; reason = `${ownerOnly(a.seg, env)} [owner-only]`; break; }
        const change = a.kind === 'write' && WRITE_TOOLS[a.via] ? { via: a.via, toolInput } : null;
        const rels = a.kind === 'write' ? [a.rel] : a.kind === 'exec' ? removedBy(a.seg).map((p) => pathInfo(p, a.cwd || env.cwd, env).rel) : [];
        const g = rels.filter(Boolean).map((rel) => testGuard.check(rel, { mainRoot: main, workDir, testGlobs, change })).find(Boolean);
        if (g) { guardRule = 'existing-test-edit'; reason = `${g.reason} [existing-test-edit]`; break; }
      }
      const m = env.yoloMarker;
      if (!guardRule && m && m.skill === 'yolo' && m.session_id && m.session_id === env.sessionId && Date.parse(m.expires) > env.now && actions.some((a) => a.kind === 'exec' && directMerge(a.seg))) {
        guardRule = 'yolo-direct-merge';
        reason = `During /sir:yolo ${m.initiative} only \`sir yolo merge\` merges: it re-checks the PR and pins its head. Never merge with gh yourself. [yolo-direct-merge]`;
      }
      if (!guardRule && toolName === 'Bash' && toolInput && toolInput.dangerouslyDisableSandbox === true) {
        const run = sandboxRun(env, main);
        if (run) { guardRule = 'sandbox-bypass'; reason = `${run} keeps the OS sandbox on: run this without dangerouslyDisableSandbox. If the sandbox blocks a step the run needs, stop the run and name the command; never run the project's code outside it. [sandbox-bypass]`; }
      }
      if (!guardRule && toolName === 'Bash' && toolInput && toolInput.dangerouslyDisableSandbox !== true) {
        const wt = sandboxedWorktree(String(toolInput.command || ''), actions, main);
        if (wt) { guardRule = 'sandbox-own-call'; reason = `Run \`${wt}\` as its own Bash call, with nothing before or after it and no git -C: a compound command stays inside the OS sandbox, where git worktree cannot write .git/worktrees; alone it matches the sandbox's excluded commands. [sandbox-own-call]`; }
      }
      if (guardRule) decision = 'deny';
    }
    // During this session's /sir:yolo run the rules that guard secrets deny in every policy mode, uploads included,
    // and a denial is listed in the run's final report; the run goes on without the action [yolo-guard].
    const ym = env.yoloMarker;
    if (!guess && !guardRule && !confinedViolation && ym && ym.skill === 'yolo' && ym.session_id && ym.session_id === env.sessionId && Date.parse(ym.expires) > env.now) {
      const f = findings.find((x) => YOLO_STOP_RULES.includes(x.rule));
      if (f) {
        guardRule = f.rule;
        decision = 'deny';
        reason = `${f.reason || f.rule}${f.detail ? ` (${f.detail})` : ''}. During /sir:yolo ${ym.initiative} this is denied in every mode and listed in the run's final report for a person to read. Do not look for the secret or send the data another way: go on with the task without it, and say in your report what you needed it for. [yolo-guard]`;
      }
    }
    // One implementer, one worktree (GAPS.md G19): the first task worktree it writes binds it; a write into
    // another, or into one a different implementer of this session holds, is denied.
    let laneBind = null;
    if (agentType === 'sir:implementer' && agentId && !confinedViolation) {
      const names = [...new Set(actions.filter((a) => a.kind === 'write' && a.rel).map((a) => WORKTREE_NAME_RE.exec(a.rel)).filter(Boolean).map((m) => m[1]))];
      const mine = readLanes(main)[sessionId || ''] || {};
      const own = mine[agentId] || null;
      const holder = (n) => Object.keys(mine).find((k) => k !== agentId && mine[k] === n);
      let lane = null;
      if (names.length > 1) lane = `it writes into ${names.length} task worktrees at once (${names.join(', ')})`;
      else if (names.length && own && names[0] !== own) lane = `it is bound to .claude/worktrees/${own}/, its own task worktree, and may not write .claude/worktrees/${names[0]}/`;
      else if (names.length && holder(names[0])) lane = `.claude/worktrees/${names[0]}/ belongs to another implementer`;
      if (lane) {
        decision = 'deny';
        reason = `sir:implementer writes only its own task worktree: ${lane}.`;
      } else if (names.length && !own) laneBind = { session: sessionId || '', agent: agentId, worktree: names[0] };
    }
    return {
      decision, class: guardRule ? 'protected' : worst.class, rule: guardRule || worst.rule, reason, mode,
      would_decision: enforceDecision, policy_version: policy.version, findings, writes,
      repo_policy_error: policy.repo_error || null, sir_root: sirRoot, lane_bind: laneBind,
    };
  };
  const result = judge(actions);
  if (result.decision === 'deny') return result;
  // G23: a hidden command word is judged as every command it could be; the first that would be denied denies it.
  const writes = actions.filter((a) => a.kind === 'write');
  const denied = (list, depthLeft) => {
    for (const a of list) {
      for (const alt of a.alts || []) {
        const r = judge([...writes, ...alt], { guess: true });
        if (r.decision === 'deny') return { a, alt, r };
        const inner = depthLeft > 0 && denied(alt, depthLeft - 1);
        if (inner) return inner;
      }
    }
    return null;
  };
  const hit = denied(actions, 2);
  if (!hit) return result;
  const as = hit.alt[0].seg.text.slice(0, 120);
  return {
    ...hit.r, rule: 'hidden-command', would_decision: 'deny', findings: [...result.findings, ...hit.r.findings], lane_bind: result.lane_bind,
    reason: `${hit.a.altWhy || `The command word ${hit.a.seg.argv[0]} is not a literal`}, and the gate denies at least one command it could be. As \`${as}\`: ${hit.r.reason} Write the command literally. [hidden-command]`,
  };
}

// Implementer lanes: { <session>: { <agent_id>: <worktree name> } } in .sir/runs/agent-lanes.json.
function lanesPath(main) { return path.join(main, '.sir', 'runs', 'agent-lanes.json'); }
function readLanes(main) {
  try { return JSON.parse(fs.readFileSync(lanesPath(main), 'utf8')) || {}; } catch { return {}; }
}
function releaseLane(main, { session, agent }) {
  const all = readLanes(main);
  if (!all[session] || !(agent in all[session])) return false;
  delete all[session][agent];
  fs.writeFileSync(lanesPath(main), JSON.stringify(all, null, 2) + '\n');
  return true;
}
function bindLane(main, { session, agent, worktree }) {
  const all = readLanes(main);
  all[session] = { ...(all[session] || {}), [agent]: worktree };
  fs.mkdirSync(path.dirname(lanesPath(main)), { recursive: true });
  fs.writeFileSync(lanesPath(main), JSON.stringify(all, null, 2) + '\n');
}

function describe(a) {
  if (a.kind === 'exec') return `exec: ${a.seg.text || a.seg.raw}`.slice(0, 200);
  if (a.kind === 'write' || a.kind === 'read') return `${a.kind}: ${a.rel || a.abs}`;
  return `${a.kind}: ${a.name}`;
}

// zsh does not word-split an unquoted parameter, so `B="node x.js"; $B loop` runs a command
// literally named "node x.js" and fails (often unnoticed behind >/dev/null). The command cannot
// work, so the gate denies it in every mode, with the fix. Only a variable this same command
// assigns a multi-word value is certain to fail; anything else is left to the opaque-shell rule.
const ASSIGNERS = new Set(['export', 'typeset', 'declare', 'local', 'readonly']);
function unsplitVariable(command, shellPath) {
  if (path.basename(String(shellPath || '')) !== 'zsh') return null;
  const vals = {};
  const note = (a) => { const i = a.indexOf('='); if (i > 0 && /^[A-Za-z_]\w*$/.test(a.slice(0, i))) vals[a.slice(0, i)] = a.slice(i + 1); };
  // The same command with the assignment dropped and the value written out, when that leaves no use of it.
  const rewrite = (name) => {
    const v = vals[name];
    let c = command.replace(new RegExp(`(^|[;&|\\n]\\s*)(?:(?:export|typeset|declare|local|readonly)\\s+)?${name}=(?:'[^']*'|"[^"]*"|\\S+)\\s*(?:;|&&|\\n)\\s*`), (m, pre) => pre);
    c = c.replace(new RegExp(`\\$\\{${name}\\}|\\$${name}(?!\\w)`, 'g'), () => v).trim();
    return c && !new RegExp(`\\$\\{?${name}(?!\\w)`).test(c) ? ` Run instead: ${c}` : '';
  };
  const hit = (name) => (/\s/.test(vals[name] || '') ? `\$${name} holds "${vals[name]}", but zsh does not split a variable into a command and its arguments, so this runs a command literally named "${vals[name]}" and fails. Write the full command each time, or define a shell function: ${name.toLowerCase()}() { ${vals[name]} "$@"; }.${rewrite(name)}` : null);
  for (const seg of shell.parse(command)) {
    if (!seg.cmd) seg.assignments.forEach(note);
    else if (ASSIGNERS.has(seg.cmd)) seg.argv.slice(1).forEach(note);
    const m = seg.argv[0] && !seg.quotedCommand && /^\$\{?([A-Za-z_]\w*)\}?$/.exec(seg.argv[0]);
    if (m && hit(m[1])) return hit(m[1]);
  }
  // ${B} as the command (the parser reads the braces as a group).
  for (const m of command.matchAll(/(?:^|[;&|\n(]\s*)\$\{([A-Za-z_]\w*)\}(?=\s|$)/g)) if (hit(m[1])) return hit(m[1]);
  return null;
}

module.exports = { YOLO_STOP_RULES, CANDIDATE_COMMANDS, bindLane, releaseLane, readLanes, evaluate, unsplitVariable, load, merge, SEVERITY, DETECTORS, READ_TOOLS, READONLY_AGENTS, CONFINED_AGENTS, DEFAULT_POLICY, actionsFor, canon };
