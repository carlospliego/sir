'use strict';
// Shared hook I/O: bounded stdin read, JSON emit, never-throw wrapper.
// Hooks must fail safe: a bug in sir must not break the user's session.

function readStdin(timeoutMs = 3000) {
  return new Promise((resolve) => {
    let buf = '';
    const timer = setTimeout(() => { process.stdin.pause(); resolve(buf); }, timeoutMs);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (d) => { buf += d; });
    process.stdin.on('end', () => { clearTimeout(timer); resolve(buf); });
    process.stdin.on('error', () => { clearTimeout(timer); resolve(buf); });
  });
}

function emit(obj) {
  if (obj) process.stdout.write(JSON.stringify(obj));
}

// run(handler): handler(input) returns an output object (or null) — exceptions are logged to stderr, exit 0.
function run(handler) {
  readStdin().then((raw) => {
    let input = {};
    try { input = raw ? JSON.parse(raw) : {}; } catch { input = {}; }
    try {
      const outp = handler(input);
      emit(outp);
    } catch (e) {
      process.stderr.write(`[sir hook] ${e && e.message ? e.message : e}\n`);
    }
  });
}

module.exports = { readStdin, emit, run };
