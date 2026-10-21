cat > work/tasks/DOC-001.md <<'MD'
# DOC-001 — Onboarding page

## Goal
New joiners can find, on one handbook page, how to get access, which meetings they will attend in week one, and who to ask.

## Inputs
`docs/index.md` (add a link to the new page)

## Constraints
One page: `docs/onboarding.md`. Plain, friendly tone; no more than about 300 words.

## Plan
1. Write docs/onboarding.md with sections: Access, Your first week, Who to ask
2. Link it from docs/index.md

## Acceptance Criteria
- [ ] The page explains that repository access is requested in the #access channel
- [ ] The page lists the three first-week meetings: standup, design review and retro
- [ ] The page ends with a "Who to ask" section that names the team lead, Ana Ruiz
- [ ] docs/index.md links to the onboarding page

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `DOC-001` — Onboarding page → [DOC-001.md](tasks\/DOC-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "plan DOC-001"
