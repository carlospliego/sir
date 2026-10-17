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

function route(config) {
  const m = { orchestrate: 'inherit', implement: 'inherit', check: 'inherit', ...(config.models || {}) };
  const agents = {};
  for (const [agent, role] of Object.entries(ROLE_OF)) agents[`sir:${agent}`] = m[role] === 'inherit' ? null : m[role];
  const warnings = [];
  if (m.check !== 'inherit' && m.check === m.implement) warnings.push(`check and implement both use "${m.check}": verifiers run on the same model as the code they judge`);
  if (m.check === 'inherit' && m.implement === 'inherit') warnings.push('check is "inherit": verifiers run on the session model; set models.check to a different alias for independent judging');
  return { tiers: m, agents, warnings, independent: m.check !== 'inherit' && m.check !== m.implement };
}

module.exports = { route, ROLE_OF };
