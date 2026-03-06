---
phase: quick
plan: 1
subsystem: security
tags: [ssrf, idor, authz, csp, rate-limiting, timing-safe, api-keys, stripe]

requires: []
provides:
  - SSRF-protected download endpoint with URL allowlist
  - IDOR ownership verification on R2 downloads
  - Studio plan guard on API key deletion
  - Duplicate subscription prevention on checkout
  - CSP header on all responses
  - Auth endpoint rate limiting (20 req/min per IP)
  - Timing-safe API key validation
affects: [api-security, middleware, api-keys]

tech-stack:
  added: []
  patterns:
    - "URL allowlist pattern for SSRF protection (isAllowedDownloadUrl)"
    - "R2 key ownership verification (extractUserIdFromR2Key)"
    - "Timing-safe comparison for API key validation (crypto.timingSafeEqual)"
    - "Auth endpoint rate limiting in middleware"

key-files:
  created: []
  modified:
    - app/api/download/route.ts
    - app/api/keys/route.ts
    - app/api/stripe/checkout/route.ts
    - middleware.ts
    - lib/rate-limit-redis.ts
    - lib/api-keys.ts

key-decisions:
  - "Used protocol + hostname allowlist for SSRF instead of DNS-based private IP blocking (not available in Edge/serverless)"
  - "CSP includes unsafe-inline and unsafe-eval for script-src (required by Next.js) but restricts img-src, connect-src, frame-src, object-src, base-uri"
  - "API key validation queries by prefix then timing-safe compares full hash (avoids full table scan while preventing timing attacks)"

patterns-established:
  - "SSRF protection: isAllowedDownloadUrl with HTTPS-only + hostname allowlist"
  - "IDOR protection: extract userId from R2 key and compare to session userId"
  - "Auth rate limiting: checkAuthRateLimit in middleware for /api/auth/* paths"

requirements-completed: [SSRF-VULN-01, AUTHZ-VULN-01, AUTHZ-VULN-02, AUTHZ-VULN-03, HARDENING]

duration: 4min
completed: 2026-03-06
---

# Quick Task 1: Fix Security Vulnerabilities from Audit Summary

**Patched SSRF/IDOR/authz-bypass/duplicate-subscription vulnerabilities and added CSP, auth rate limiting, and timing-safe API key validation**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-06T00:20:33Z
- **Completed:** 2026-03-06T00:24:38Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- Fixed SSRF in /api/download with URL allowlist (HTTPS-only, approved hosts) and redirect:"error" + timeout
- Fixed IDOR in /api/download with R2 key ownership verification against session userId
- Added missing Studio plan guard on DELETE /api/keys
- Added duplicate subscription guard on /api/stripe/checkout (queries for active/trialing/past_due)
- Added Content-Security-Policy header restricting img-src, connect-src, frame-src, object-src, base-uri
- Added auth endpoint rate limiting at 20 req/min per IP
- Added Cache-Control: no-store on auth responses
- Replaced DB-level hash comparison with crypto.timingSafeEqual for API key validation

## Task Commits

Each task was committed atomically:

1. **Task 1: Fix SSRF, IDOR, authorization bypass, and duplicate subscription vulnerabilities** - `67ec214` (fix)
2. **Task 2: Add hardening - CSP headers, auth rate limiting, cache-control, timing-safe comparison** - `e29b90b` (feat)

## Files Created/Modified
- `app/api/download/route.ts` - SSRF-safe download with URL allowlist + IDOR ownership check
- `app/api/keys/route.ts` - Added Studio plan check on DELETE handler
- `app/api/stripe/checkout/route.ts` - Added duplicate subscription guard before checkout
- `middleware.ts` - Added CSP header, auth rate limiting on /api/auth/*, cache-control
- `lib/rate-limit-redis.ts` - Added auth rate limiter (20 req/min, rl:auth prefix)
- `lib/api-keys.ts` - Timing-safe API key validation via prefix lookup + crypto.timingSafeEqual

## Decisions Made
- Used protocol + hostname allowlist for SSRF instead of DNS-based private IP blocking (not available in Edge/serverless)
- CSP includes unsafe-inline and unsafe-eval for script-src (required by Next.js) but still provides value by restricting other directives
- API key validation queries by prefix then timing-safe compares full hash to balance performance and security

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Made middleware callback async for rate limiting**
- **Found during:** Task 2 (middleware CSP + rate limiting)
- **Issue:** The auth middleware callback was synchronous but checkAuthRateLimit requires await
- **Fix:** Changed `auth((req) => {` to `auth(async (req) => {`
- **Files modified:** middleware.ts
- **Committed in:** e29b90b (Task 2 commit)

**2. [Rule 1 - Bug] Fixed IP extraction in middleware (no .ip property)**
- **Found during:** Task 2 (middleware auth rate limiting)
- **Issue:** Next.js 16 NextAuthRequest type does not have `.ip` property
- **Fix:** Used x-forwarded-for + x-real-ip headers as fallback instead of req.ip
- **Files modified:** middleware.ts
- **Committed in:** e29b90b (Task 2 commit)

---

**Total deviations:** 2 auto-fixed (2 bugs)
**Impact on plan:** Both auto-fixes necessary for the code to compile. No scope creep.

## Issues Encountered
- Stale .next dev cache contained references to a deleted /api/erase-text route causing build failure. Cleared .next directory to resolve (pre-existing issue, not caused by our changes).

## User Setup Required
None - no external service configuration required.

---
*Quick Task: 1-fix-security-vulnerabilities-from-audit*
*Completed: 2026-03-06*

## Self-Check: PASSED
- All 7 modified/created files verified present
- Both task commits (67ec214, e29b90b) verified in git log
- All 7 must_have patterns verified in target files
