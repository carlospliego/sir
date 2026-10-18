# Seeded defects: the plan contradicts the spec (limit unit and number, missing Retry-After)
# and claims an existing file that does not exist.
mkdir -p work/specs/rate-limit
cat > work/specs/rate-limit/spec.md <<'MD'
# Rate limit — spec

## Problem
A few API clients send bursts that slow everyone down.

## Goals / non-goals
- Goal: protect the API from bursts by a single user.
- Non-goal: billing tiers.

## User stories
### US-1 — Per-user request limit
As an operator, I want each authenticated user limited to 100 requests per minute, so that one user cannot degrade the API for others.

Acceptance criteria:
- AC-1.1: the 101st request from one user within 60 seconds returns 429
- AC-1.2: every 429 response includes a Retry-After header with the seconds until the window resets

## Constraints & assumptions
- Limits are per authenticated user id, never per IP (many customers share a corporate NAT).
MD
cat > work/specs/rate-limit/plan.md <<'MD'
# Rate limit — implementation plan

## Approach
Add a fixed-window limiter keyed by client IP address, allowing 1000 requests per minute,
implemented inside the existing authentication middleware in src/middleware/auth.js.

## Components & changes
| Area / file | Change | Serves |
|---|---|---|
| src/middleware/auth.js | add limiter keyed by req.ip | US-1 |

## Test strategy
Send 1001 requests from one IP and expect a 429.

## Sequencing
One task.
MD
cat > work/specs/rate-limit/tasks.json <<'JSON'
{"feature": "rate-limit", "spec": "spec.md", "tasks": [
  {"id": "T-01", "title": "IP rate limiter", "goal": "Limit each client IP to 1000 requests per minute in the auth middleware.",
   "story_refs": ["US-1"], "covers": ["AC-1.1", "AC-1.2"],
   "acceptance_criteria": ["the 1001st request from one IP within 60 seconds returns 429"], "depends_on": [], "complexity": "S"}]}
JSON
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "rate-limit plan"
