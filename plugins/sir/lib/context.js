'use strict';
// Context-pressure estimation for the context-monitor hook.
// Preferred source: the bridge file written by sir's statusline (live remaining %).
// Fallback: token usage of the last assistant turn in the transcript ÷ configured window.
const fs = require('fs');
const os = require('os');
const path = require('path');

const FALLBACK_WINDOW = 200000;
const BRIDGE_MAX_AGE_MS = 60000;

function safeId(id) { return String(id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80); }
function bridgePath(sessionId) { return path.join(os.tmpdir(), `sir-ctx-${safeId(sessionId)}.json`); }
function statePath(sessionId) { return path.join(os.tmpdir(), `sir-ctx-state-${safeId(sessionId)}.json`); }

function fromBridge(sessionId, now = Date.now()) {
  try {
    const b = JSON.parse(fs.readFileSync(bridgePath(sessionId), 'utf8'));
    if (now - b.ts > BRIDGE_MAX_AGE_MS || typeof b.remaining_pct !== 'number') return null;
    return { remaining_pct: b.remaining_pct, source: 'statusline' };
  } catch { return null; }
}

function tail(file, bytes = 262144) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const start = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    return buf.toString('utf8');
  } finally { fs.closeSync(fd); }
}

function fromTranscript(transcriptPath, windowTokens) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return null;
  const lines = tail(transcriptPath).split('\n').reverse();
  for (const line of lines) {
    if (!line.includes('"usage"')) continue;
    let rec;
    try { rec = JSON.parse(line); } catch { continue; }
    const msg = rec.message || {};
    const u = msg.usage;
    if (!u || rec.isSidechain) continue;
    const used = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0);
    const model = String(msg.model || '');
    const window = windowTokens || (/\[1m\]/i.test(model) ? 1000000 : FALLBACK_WINDOW);
    return { remaining_pct: Math.max(0, Math.round(100 - (used / window) * 100)), used_tokens: used, window, source: 'transcript' };
  }
  return null;
}

// Decide whether to warn. Warn once per level crossing; repeat critical every `repeatEvery` calls.
function decide(remaining, prev, { warnPct, criticalPct, repeatEvery = 10 }) {
  const level = remaining <= criticalPct ? 'critical' : remaining <= warnPct ? 'warning' : 'ok';
  const state = { level, calls_since_warn: (prev && prev.calls_since_warn != null ? prev.calls_since_warn : 0) + 1 };
  let warn = false;
  const rank = { ok: 0, warning: 1, critical: 2 };
  if (level !== 'ok') {
    if (!prev || rank[level] > rank[prev.level || 'ok']) warn = true;
    else if (level === 'critical' && state.calls_since_warn >= repeatEvery) warn = true;
  }
  if (warn) state.calls_since_warn = 0;
  return { level, warn, state };
}

module.exports = { bridgePath, statePath, fromBridge, fromTranscript, decide, FALLBACK_WINDOW };
