'use strict';
// Shared hook I/O: bounded stdin read, JSON emit, never-throw wrapper.
// Hooks fail safe (a bug in sir must not break the user's session), except the PreToolUse gate,
// which fails closed in sir-hook.js: run() tells the handler when its input could not be read.
//   SIR_HOOK_STDIN_MS — how long to wait for stdin to close (default 3000).

function stdinTimeout() {
  const n = Number(process.env.SIR_HOOK_STDIN_MS);
  return Number.isFinite(n) && n > 0 ? n : 3000;
}

// Resolves {raw, timedOut}. On timeout stdin is destroyed so the process can exit.
function readStdin(timeoutMs = stdinTimeout()) {
  return new Promise((resolve) => {
    let buf = '';
    let done = false;
    const finish = (timedOut) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (timedOut) { try { process.stdin.destroy(); } catch { /* already closed */ } }
      resolve({ raw: buf, timedOut });
    };
    const timer = setTimeout(() => finish(true), timeoutMs);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (d) => { buf += d; });
    process.stdin.on('end', () => finish(false));
    process.stdin.on('error', () => finish(false));
  });
}

// Parse a raw hook payload. inputError: null | 'empty' | 'unparseable' | 'timeout' | 'no-tool-name'.
// 'no-tool-name' (not an object with a string tool_name) only matters to pre-tool; other events ignore it.
// On a timeout the buffered text is still parsed: a complete JSON object whose pipe was simply left
// open reaches the handlers, while inputError stays 'timeout' so the pre-tool gate still denies.
function parseInput(raw, timedOut) {
  if (timedOut) return { input: parseRaw(raw).input, meta: { inputError: 'timeout' } };
  return parseRaw(raw);
}

function parseRaw(raw) {
  if (!raw || !raw.trim()) return { input: {}, meta: { inputError: 'empty' } };
  let v;
  try { v = JSON.parse(raw); } catch { return { input: {}, meta: { inputError: 'unparseable' } }; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { input: {}, meta: { inputError: 'no-tool-name' } };
  return { input: v, meta: { inputError: typeof v.tool_name === 'string' && v.tool_name ? null : 'no-tool-name' } };
}

function emit(obj) {
  if (obj) process.stdout.write(JSON.stringify(obj));
}

// run(handler): handler(input, meta) returns an output object (or null) — exceptions are logged to stderr, exit 0.
function run(handler) {
  readStdin().then(({ raw, timedOut }) => {
    const { input, meta } = parseInput(raw, timedOut);
    try {
      const outp = handler(input, meta);
      emit(outp);
    } catch (e) {
      process.stderr.write(`[sir hook] ${e && e.message ? e.message : e}\n`);
    }
  });
}

module.exports = { readStdin, parseInput, emit, run };
