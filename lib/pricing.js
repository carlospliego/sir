'use strict';
// USD cost of model usage, per tier (GAPS.md G3). Rates are first-party Anthropic API list prices per million
// tokens for each tier's current model (Claude API reference, cached 2026-10-06). An older model in a transcript is
// priced at its tier's current rate, so historic costs are approximate. Cache writes are 1.25× input (5-minute
// TTL) or 2× (1-hour); fast mode is 2× the standard rates. Unknown models price as null and are reported as
// unpriced tokens, never guessed. Update RATES when list prices change.
const RATES = {
  fable: { input: 10, output: 50, cache_read: 0.25 },
  opus: { input: 4, output: 20, cache_read: 0.2 },
  sonnet: { input: 2, output: 10, cache_read: 0.2 },
  haiku: { input: 0.1, output: 0.5, cache_read: 0.01 },
};
const WRITE_5M = 1.25;
const WRITE_1H = 2;
const FAST = 2;

// The tier of a model id or alias: fable (Mythos too), opus, sonnet, haiku, or null.
function tierOf(model) {
  const m = String(model || '').toLowerCase();
  if (/fable|mythos/.test(m)) return 'fable';
  for (const t of ['opus', 'sonnet', 'haiku']) if (m.includes(t)) return t;
  return null;
}

const n = (v) => (Number.isFinite(v) ? v : 0);

// USD for one message's `usage` block, or null when the model's tier is unknown.
function usd(usage, model) {
  const tier = tierOf(model);
  if (!tier || !usage) return null;
  const r = RATES[tier];
  const cc = usage.cache_creation || null;
  const w1h = cc ? n(cc.ephemeral_1h_input_tokens) : 0;
  const w5m = cc ? n(cc.ephemeral_5m_input_tokens) : n(usage.cache_creation_input_tokens);
  const dollars = (n(usage.input_tokens) * r.input + n(usage.output_tokens) * r.output + n(usage.cache_read_input_tokens) * r.cache_read
    + w5m * r.input * WRITE_5M + w1h * r.input * WRITE_1H) / 1e6;
  return usage.speed === 'fast' ? dollars * FAST : dollars;
}

module.exports = { RATES, tierOf, usd };
