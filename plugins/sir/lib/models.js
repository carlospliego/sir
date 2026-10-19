'use strict';
// Model routing by role. Producers use the `implement` tier; judges use the `check` tier, so the
// model that verifies work is chosen separately from the one that did it. `inherit` = no override
// (the agent runs on the session's model); skills pass a non-null route as the Agent `model` param.
const ROLE_OF = {
  implementer: 'implement',
  'fix-author': 'implement',
  surveyor: 'implement',
  'review-specialist': 'implement',
  'ac-verifier': 'check',
  'ac-refuter': 'check',
  'review-validator': 'check',
};

// A kit routes its own agents too: its producer is a producer (implement) unless the kit names its role,
// and `models: {implement: [...], check: [...]}` in kit.yaml gives the role of each other agent it ships.
function route(config, kit) {
  const m = { orchestrate: 'inherit', implement: 'inherit', check: 'inherit', ...(config.models || {}) };
  const agents = {};
  for (const [agent, role] of Object.entries(ROLE_OF)) agents[`sir:${agent}`] = m[role] === 'inherit' ? null : m[role];
  const kitRoles = { ...((kit && kit.producer && kit.producer.agent) ? { [kit.producer.agent]: 'implement' } : {}) };
  for (const [role, list] of Object.entries((kit && kit.models) || {})) for (const a of list || []) kitRoles[a] = role;
  for (const [agent, role] of Object.entries(kitRoles)) if (!agent.startsWith('sir:')) agents[agent] = m[role] === 'inherit' ? null : m[role];
  // Effort per role (config `effort`): the session's --effort does not reach agents, so a spawn passes it.
  const e = config.effort || {};
  const roleOf = { ...Object.fromEntries(Object.entries(ROLE_OF).map(([a, r]) => [`sir:${a}`, r])), ...Object.fromEntries(Object.entries(kitRoles).filter(([a]) => !a.startsWith('sir:'))) };
  const effort = Object.fromEntries(Object.entries(roleOf).map(([a, r]) => [a, e[r] || null]));
  const warnings = [];
  if (m.check !== 'inherit' && m.check === m.implement) warnings.push(`check and implement both use "${m.check}": verifiers run on the same model as the code they judge`);
  if (m.check === 'inherit' && m.implement === 'inherit') warnings.push('check is "inherit": verifiers run on the session model; set models.check to a different alias for independent judging');
  return { tiers: m, agents, effort, warnings, independent: m.check !== 'inherit' && m.check !== m.implement };
}

module.exports = { route, ROLE_OF };
