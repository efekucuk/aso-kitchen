---
phase: quick
plan: 1
type: execute
wave: 1
depends_on: []
files_modified:
  - app/api/download/route.ts
  - app/api/keys/route.ts
  - app/api/stripe/checkout/route.ts
  - middleware.ts
  - lib/api-keys.ts
  - lib/rate-limit-redis.ts
autonomous: true
requirements: [SSRF-VULN-01, AUTHZ-VULN-01, AUTHZ-VULN-02, AUTHZ-VULN-03, HARDENING]

must_haves:
  truths:
    - "/api/download rejects arbitrary URLs not in the allowlist"
    - "/api/download rejects requests where authenticated user does not own the R2 resource"
    - "/api/keys DELETE rejects non-studio users with 403"
    - "/api/stripe/checkout rejects subscription creation when user has active/trialing/past_due subscription"
    - "CSP header is present on all responses"
    - "Auth endpoints are rate-limited"
    - "API key validation uses timing-safe comparison"
  artifacts:
    - path: "app/api/download/route.ts"
      provides: "SSRF-safe download with ownership check"
      contains: "isAllowedDownloadUrl"
    - path: "app/api/keys/route.ts"
      provides: "Studio plan check on DELETE"
      contains: "plan !== \"studio\""
    - path: "app/api/stripe/checkout/route.ts"
      provides: "Duplicate subscription guard"
      contains: "subscriptions"
    - path: "middleware.ts"
      provides: "CSP header, auth rate limiting, cache-control on auth"
      contains: "Content-Security-Policy"
    - path: "lib/api-keys.ts"
      provides: "Timing-safe API key comparison"
      contains: "timingSafeEqual"
    - path: "lib/rate-limit-redis.ts"
      provides: "Auth rate limiter"
      contains: "rl:auth"
  key_links:
    - from: "app/api/download/route.ts"
      to: "allowlist validation"
      via: "isAllowedDownloadUrl check before any fetch"
      pattern: "isAllowedDownloadUrl"
    - from: "app/api/download/route.ts"
      to: "session userId"
      via: "R2 key userId segment compared to authenticated user"
      pattern: "r2Key.*userId|userId.*r2Key"
    - from: "middleware.ts"
      to: "lib/rate-limit-redis.ts"
      via: "checkAuthRateLimit on /api/auth paths"
      pattern: "checkAuthRateLimit"
---

<objective>
Fix 4 security vulnerabilities identified in the security audit and add hardening measures.

Purpose: Close SSRF, IDOR, and authorization bypass vulnerabilities before they can be exploited. Add defense-in-depth hardening (CSP, auth rate limiting, timing-safe comparison).
Output: Patched API routes, hardened middleware, timing-safe API key validation.
</objective>

<execution_context>
@C:/Users/ADX/.claude/get-shit-done/workflows/execute-plan.md
@C:/Users/ADX/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@app/api/download/route.ts
@app/api/keys/route.ts
@app/api/stripe/checkout/route.ts
@middleware.ts
@lib/api-keys.ts
@lib/rate-limit-redis.ts
@lib/security.ts
@app/api/proxy-image/route.ts

<interfaces>
From lib/r2.ts:
```typescript
export function extractR2Key(value: string): string | null;
// R2 key format: "generations/{userId}/{generationId}/{index}.png"
```

From lib/api-auth.ts:
```typescript
export async function requireAuth(): Promise<{ userId: string; plan: string } | NextResponse>;
export function isAuthError(result: unknown): result is NextResponse;
```

From lib/rate-limit-redis.ts:
```typescript
export interface RateLimitResult { allowed: boolean; remaining: number; resetAt: number; }
export async function checkRateLimit(identifier: string, plan?: string): Promise<RateLimitResult>;
export async function checkGeneralRateLimit(identifier: string): Promise<RateLimitResult>;
```

From lib/db/schema.ts:
```typescript
export const subscriptions = pgTable("subscriptions", {
  userId: text("user_id"), // .unique()
  status: subscriptionStatusEnum("status"), // "active" | "past_due" | "canceled" | "canceling" | "trialing"
  // ...
});
```

From app/api/proxy-image/route.ts (SSRF protection pattern to replicate):
```typescript
const ALLOWED_HOSTS = new Set(["replicate.delivery", "pbxt.replicate.delivery"]);
function isAllowedUrl(url: string): boolean {
  const parsed = new URL(url);
  if (ALLOWED_HOSTS.has(parsed.hostname)) return true;
  if (parsed.hostname.endsWith(".r2.cloudflarestorage.com")) return true;
  return false;
}
```
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Fix SSRF, IDOR, authorization bypass, and duplicate subscription vulnerabilities</name>
  <files>app/api/download/route.ts, app/api/keys/route.ts, app/api/stripe/checkout/route.ts</files>
  <action>
**app/api/download/route.ts — SSRF + IDOR fix:**

1. Add URL allowlist validation for the fallback fetch path (line ~62). Create an `isAllowedDownloadUrl` function matching the pattern from `app/api/proxy-image/route.ts`. Allowed hosts: `"replicate.delivery"`, `"pbxt.replicate.delivery"`. Also allow hostnames ending in `.r2.cloudflarestorage.com`. Also allow hostnames ending in `.mzstatic.com` (Apple CDN, used for app icons). Reject all other URLs with 400.

2. For the fallback fetch call, add safety options: `{ redirect: "error", signal: AbortSignal.timeout(5000) }` to prevent redirect-based SSRF and hang attacks.

3. Add private IP blocking: after `new URL(url)`, check that `parsed.protocol` is `"https:"` (reject `http:`, `file:`, `ftp:`, etc.). Do NOT attempt DNS-based private IP resolution (not available in Edge/serverless) — protocol + allowlist is sufficient.

4. Add IDOR ownership check: After `extractR2Key(url)` succeeds and before fetching from S3, parse the R2 key to extract the userId segment. The key format is `generations/{userId}/{generationId}/{index}.png`. Compare the extracted userId against `authResult.userId`. If they don't match, return 403 `{ error: "Forbidden" }`. This ensures users can only download their own images.

5. Also apply the ownership check pattern on the fallback path: if the URL contains an R2 public URL path with a generations key, extract and verify ownership there too. If the URL is a non-R2 allowed host (Replicate CDN), skip ownership check (those are temporary CDN URLs not tied to storage).

**app/api/keys/route.ts — Missing plan check on DELETE:**

6. In the DELETE handler, after destructuring `authResult`, add `plan` to the destructured values (currently only `userId` is extracted). Add the same Studio plan guard that GET and POST have:
```typescript
if (plan !== "studio") {
  return apiError(ErrorCode.FORBIDDEN, "API keys are only available on the Studio plan.", 403);
}
```

**app/api/stripe/checkout/route.ts — Duplicate subscription guard:**

7. For subscription type checkouts only (not top-ups), before calling `createCheckoutSession`, query the `subscriptions` table for an existing active subscription:
```typescript
import { subscriptions } from "@/lib/db/schema";
import { eq, inArray, and } from "drizzle-orm";

const existingSub = await db.query.subscriptions.findFirst({
  where: and(
    eq(subscriptions.userId, userId),
    inArray(subscriptions.status, ["active", "trialing", "past_due"])
  ),
});
if (existingSub) {
  return apiError(ErrorCode.VALIDATION_ERROR, "You already have an active subscription. Use the billing portal to manage your plan.", 409);
}
```
Place this check after the `plan` and `interval` validation but before `createCheckoutSession`.
  </action>
  <verify>
    <automated>npm run build 2>&1 | tail -5</automated>
  </verify>
  <done>
- /api/download rejects URLs not in allowlist with 400
- /api/download rejects downloads where R2 key userId does not match session userId with 403
- /api/download fallback fetch uses redirect:"error" and AbortSignal.timeout(5000)
- /api/keys DELETE returns 403 for non-studio users
- /api/stripe/checkout returns 409 when user has active/trialing/past_due subscription
  </done>
</task>

<task type="auto">
  <name>Task 2: Add hardening — CSP headers, auth rate limiting, cache-control, timing-safe comparison</name>
  <files>middleware.ts, lib/rate-limit-redis.ts, lib/api-keys.ts</files>
  <action>
**lib/rate-limit-redis.ts — Add auth rate limiter:**

1. Add a new `auth` limiter to the `limiters` object: `Ratelimit.slidingWindow(20, "60 s")` with prefix `"rl:auth"`. This is stricter than general (20 vs 60) to slow brute-force on auth endpoints.

2. Export a new `checkAuthRateLimit(identifier: string): Promise<RateLimitResult>` function following the same pattern as `checkGeneralRateLimit`. Use `limiters.auth`. Fail closed on Redis error.

**middleware.ts — CSP header, auth rate limiting, cache-control:**

3. Add `Content-Security-Policy` to the `SECURITY_HEADERS` object:
```
"Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.r2.dev https://replicate.delivery https://pbxt.replicate.delivery https://*.mzstatic.com https://lh3.googleusercontent.com; connect-src 'self' https://api.stripe.com; frame-src https://js.stripe.com; font-src 'self'; object-src 'none'; base-uri 'self'"
```
Note: `unsafe-inline` and `unsafe-eval` in script-src are needed for Next.js. This CSP still provides value by restricting img-src, connect-src, frame-src, object-src, and base-uri.

4. In the public paths handler (the `if (isPublic(pathname))` block), add auth-specific handling BEFORE the early return. If `pathname.startsWith("/api/auth")`:
   - Apply rate limiting: import `checkAuthRateLimit` from `@/lib/rate-limit-redis`. Use the request IP as identifier (`req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.ip || "unknown"`). If rate limit exceeded, return 429 with security headers.
   - After the rate limit check, continue to return `addSecurityHeaders(NextResponse.next())` but also set `Cache-Control: no-store, no-cache, must-revalidate` on the response for `/api/auth` paths.

**lib/api-keys.ts — Timing-safe comparison:**

5. Change the `validateApiKey` function to use timing-safe comparison instead of direct hash string equality via DB query. The current approach hashes the input key and queries `WHERE hashedKey = ?` which uses DB-level string comparison (not timing-safe). Replace with:
   - Keep the hash computation of the input key
   - Instead of querying by `hashedKey`, query all non-revoked keys for ALL users (this is problematic at scale). Better approach: query by the key prefix (`ask_` + first 8 hex = first 12 chars) to narrow results, then timing-safe compare the full hash. Update the query:
   ```typescript
   import { eq, and } from "drizzle-orm";
   import crypto from "crypto";

   const prefix = rawKey.slice(0, 12);
   const candidates = await db.query.apiKeys.findMany({
     where: and(
       eq(apiKeys.prefix, prefix),
       eq(apiKeys.revoked, false)
     ),
   });
   ```
   - Then loop through candidates and use `crypto.timingSafeEqual` to compare:
   ```typescript
   const inputHashBuffer = Buffer.from(hashedKey, "hex");
   const match = candidates.find((candidate) => {
     const candidateHashBuffer = Buffer.from(candidate.hashedKey, "hex");
     if (inputHashBuffer.length !== candidateHashBuffer.length) return false;
     return crypto.timingSafeEqual(inputHashBuffer, candidateHashBuffer);
   });
   if (!match) return null;
   ```
   - Replace all subsequent references to `key` with `match` (expiry check, lastUsedAt update, user lookup).
   - Add `import crypto from "crypto";` at the top of the file (Node.js crypto module for `timingSafeEqual`; the existing `crypto.subtle` and `crypto.getRandomValues` are Web Crypto API globals — they still work).
  </action>
  <verify>
    <automated>npm run build 2>&1 | tail -5</automated>
  </verify>
  <done>
- CSP header present in SECURITY_HEADERS with restrictive directives
- /api/auth/* endpoints rate-limited at 20 req/min per IP
- /api/auth/* responses include Cache-Control: no-store
- API key validation uses crypto.timingSafeEqual for hash comparison
- All changes compile without errors
  </done>
</task>

</tasks>

<verification>
1. `npm run build` completes without errors
2. `npm run lint` passes
3. Manual spot-check: review each modified file to confirm the security fix is in place
</verification>

<success_criteria>
- All 4 vulnerabilities (SSRF, IDOR, missing plan check, duplicate subscription) are patched
- All 4 hardening measures (CSP, auth rate limiting, cache-control, timing-safe) are implemented
- Build passes cleanly
</success_criteria>

<output>
After completion, create `.planning/quick/1-fix-security-vulnerabilities-from-audit/1-SUMMARY.md`
</output>
