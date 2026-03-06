# Codebase Concerns

**Analysis Date:** 2026-03-06

## Tech Debt

**Duplicate CSRF/Origin Validation Logic:**
- Issue: Origin validation is implemented twice with different behavior. `middleware.ts` (line 34) rejects requests with no origin AND no referer. `lib/security.ts` (line 20) allows requests with no origin and no referer (`return true`). The middleware version is the one actively used; `lib/security.ts` `validateOrigin` is exported but unused at runtime.
- Files: `middleware.ts`, `lib/security.ts`
- Impact: Confusion about which implementation is authoritative. If a developer mistakenly imports from `lib/security.ts` for a new route, they get weaker CSRF protection.
- Fix approach: Delete the duplicate in `lib/security.ts` or align the behavior. Keep the stricter middleware version as canonical.

**Duplicate S3 Client Instantiation:**
- Issue: `lib/r2.ts` and `app/api/download/route.ts` both create independent S3Client instances with identical configuration. Any config change must be made in two places.
- Files: `lib/r2.ts` (line 9), `app/api/download/route.ts` (line 6)
- Impact: Maintenance burden. Risk of config drift between the two clients.
- Fix approach: Export the S3 client from `lib/r2.ts` and import it in the download route.

**Duplicate Security Headers:**
- Issue: Security headers are defined in both `middleware.ts` (line 14) and `lib/security.ts` (line 46). The middleware version includes `Strict-Transport-Security` while `lib/security.ts` does not.
- Files: `middleware.ts`, `lib/security.ts`
- Impact: Same as CSRF duplication -- confusion about source of truth.
- Fix approach: Single export from `lib/security.ts`, imported by middleware.

**Massive Orchestrator Component:**
- Issue: `components/aso-kitchen.tsx` is 955 lines and handles generation, upscale, history management, tree state syncing, polling recovery, and more. The `handleGenerate` callback alone is ~350 lines.
- Files: `components/aso-kitchen.tsx`
- Impact: Hard to modify without regression. Any change to generation flow requires understanding the entire file. High cognitive load.
- Fix approach: Extract upscale flow, history persistence, and polling recovery into separate hooks or utility functions. The `handleGenerate` callback should delegate to smaller, testable units.

**Duplicated Polling Logic in use-generation.ts:**
- Issue: The polling loop is implemented three times: in `pollIncomplete`, `retrySingle`, and `refineSingle`. All three have identical 60-attempt, 2-second-interval polling with the same abort/error handling.
- Files: `lib/use-generation.ts` (lines 40-77, 168-194, 240-265)
- Impact: Bug fixes to polling must be applied in three places. Easy to miss one.
- Fix approach: Extract a shared `pollSinglePrediction(predictionId, signal)` helper and use it in all three methods.

**Widespread `any` Types in Stripe Webhook:**
- Issue: All webhook handler functions use `any` for Stripe event objects (7 instances). A file-level eslint-disable suppresses the warnings.
- Files: `app/api/stripe/webhook/route.ts` (lines 15, 25, 87, 130, 212, 267, 300, 315, 338)
- Impact: No compile-time safety for Stripe event field access. Typos in field paths (e.g., `subscription.items?.data?.[0]?.price?.id`) won't be caught.
- Fix approach: Use Stripe SDK types (`Stripe.Checkout.Session`, `Stripe.Subscription`, etc.) instead of `any`. The SDK provides these.

**Heavy eslint-disable Usage:**
- Issue: 17 eslint-disable comments across the codebase, mostly `@typescript-eslint/no-explicit-any` and `react-hooks/exhaustive-deps`.
- Files: `lib/storage.ts`, `lib/use-history-v2.ts`, `components/aso-kitchen.tsx`, `app/api/stripe/webhook/route.ts`
- Impact: Suppressed warnings may hide real issues, especially the `exhaustive-deps` disables which can cause stale closure bugs.
- Fix approach: Address the root causes: add proper types for storage/history data shapes, and restructure effects to satisfy exhaustive-deps naturally.

**Untyped `body as Record<string, unknown>` Casts:**
- Issue: Both `app/api/generate/route.ts` (line 76) and `app/api/v1/generate/route.ts` (line 76) cast the request body to `Record<string, unknown>` and then destructure with individual `as` casts. No runtime type narrowing after validation.
- Files: `app/api/generate/route.ts`, `app/api/v1/generate/route.ts`
- Impact: Validation runs but the TypeScript compiler doesn't know about it. Field access is effectively untyped.
- Fix approach: Have `validateGenerateRequest` return a typed, narrowed result (discriminated union) instead of `{ valid: boolean; error: string }`.

## Known Bugs

**Credit Deduction Before Concurrent Generation Check (Race Window):**
- Symptoms: Credits are deducted at line 81 of `app/api/generate/route.ts`, but the concurrent generation check happens at line 92. If a user has a generation in progress, their credits are deducted and then the request is rejected -- but credits are NOT refunded.
- Files: `app/api/generate/route.ts` (lines 80-112)
- Trigger: User quickly double-clicks Send while a generation is already running.
- Workaround: The 10-minute window and single-row limit make this rare, but credits are silently lost when it happens.

**Download Route SSRF Risk:**
- Symptoms: The `/api/download` endpoint (line 62) fetches arbitrary external URLs when the R2 key extraction fails. An attacker could provide internal network URLs (e.g., `http://169.254.169.254/`) to probe infrastructure.
- Files: `app/api/download/route.ts` (lines 60-76)
- Trigger: Craft a `url` parameter that doesn't match R2 key patterns.
- Workaround: Auth is required, limiting exposure to authenticated users only.

## Security Considerations

**Non-Validated Environment Variables:**
- Risk: Multiple modules use `process.env.VAR!` (non-null assertion) without runtime validation. If any env var is missing, the app crashes at runtime with an unhelpful error.
- Files: `lib/r2.ts` (lines 11-14), `lib/rate-limit-redis.ts` (lines 5-6), `lib/stripe.ts` (line 6), `lib/circuit-breaker.ts` (lines 7-8), `lib/killswitch.ts` (lines 4-5), `app/api/download/route.ts` (lines 8-11)
- Current mitigation: None. Module-level `!` assertions crash the process on import.
- Recommendations: Add startup validation (e.g., a `lib/env.ts` module with zod schema) that fails fast with clear error messages listing which vars are missing.

**Download Endpoint as Open Proxy:**
- Risk: `/api/download` can fetch arbitrary external URLs. Even though auth is required, a compromised account could use this as a proxy for SSRF attacks.
- Files: `app/api/download/route.ts` (lines 60-76)
- Current mitigation: Auth required. The URL parameter is used as-is.
- Recommendations: Restrict external URL fetching to known domains (Replicate CDN, R2 endpoints). Validate URL scheme is `https://` only.

**Admin Access via Environment Variable:**
- Risk: Admin emails are configured via `ADMIN_EMAILS` env var, parsed at runtime. No secondary verification (MFA, separate auth flow).
- Files: `middleware.ts` (lines 59-66)
- Current mitigation: Email matching is case-insensitive and trimmed.
- Recommendations: Acceptable for current scale. Consider role-based access in DB if admin surface grows.

**In-Memory Presigned URL Cache:**
- Risk: `lib/r2.ts` caches presigned URLs in a module-level `Map`. In a serverless/edge environment, this cache is per-instance and may grow unbounded during a long-lived function invocation.
- Files: `lib/r2.ts` (line 83)
- Current mitigation: Cache entries have TTL-based expiry checks on read, but stale entries are never evicted.
- Recommendations: Add a max-size cap or periodic cleanup. Consider using a `WeakRef`-based cache or LRU implementation.

## Performance Bottlenecks

**Sequential R2 Uploads in API v1 Generate:**
- Problem: The public API route uploads results to R2 sequentially in a `for` loop, unlike the internal route which uses `Promise.allSettled` for parallel uploads.
- Files: `app/api/v1/generate/route.ts` (lines 135-149) vs `app/api/generate/route.ts` (lines 202-231)
- Cause: Sequential `await` in a loop.
- Improvement path: Use `Promise.allSettled` for parallel uploads, matching the internal route pattern.

**N+1 Query in History Fetch:**
- Problem: `lib/use-history-v2.ts` fetches all history items in a single request, but the server-side `/api/history` route joins generations with results. If the query isn't optimized, this could be slow for users with many generations.
- Files: `lib/use-history-v2.ts` (line 36), the corresponding API route
- Cause: Fetching up to 100 items with nested results.
- Improvement path: Monitor query performance. Add pagination cursor instead of offset-based `limit=100`.

**Blocking Thumbnail Generation:**
- Problem: After a successful generation, the client generates 64x64 thumbnails by loading full images into a canvas. For batch sizes of 3, this loads three full-resolution images just for thumbnails.
- Files: `lib/storage.ts` (lines 227-246), `components/aso-kitchen.tsx` (lines 410-417)
- Cause: Client-side image processing of full-resolution images.
- Improvement path: Generate thumbnails server-side during R2 upload, or use `<img>` with `sizes` attribute.

**DB Connection Pool Size:**
- Problem: Pool `max` is set to 3 connections. Under concurrent requests (admin stats, multiple users generating simultaneously), this could become a bottleneck.
- Files: `lib/db/index.ts` (line 7)
- Cause: Conservative pool sizing, likely for Vercel serverless limits.
- Improvement path: Acceptable for current scale. Monitor connection wait times. Consider connection pooling via PgBouncer or Neon/Supabase pooler if scaling up.

## Fragile Areas

**aso-kitchen.tsx Orchestrator:**
- Files: `components/aso-kitchen.tsx`
- Why fragile: 955-line component with deeply interleaved concerns: generation, upscale, history sync, tree state, polling recovery, error handling. Multiple `useRef` instances track cross-render state (`generatingNodeIdRef`, `nodeToServerIdRef`, `pendingCheckedRef`). The `handleGenerate` callback closes over `state` and `history` arrays, creating stale closure risks (mitigated by being in the dependency array, but the array is large).
- Safe modification: When changing generation flow, test: (1) fresh generation, (2) refinement from existing result, (3) upscale via composer, (4) page refresh during generation, (5) cancel mid-generation. All five paths go through this component.
- Test coverage: No unit tests for this component. All testing must be manual or E2E.

**Credit System Atomicity:**
- Files: `lib/credits.ts`, `app/api/generate/route.ts`
- Why fragile: Credits are deducted before Replicate is called (optimistic deduction). Refunds happen in catch blocks. If the process crashes between deduction and refund, credits are lost. The refund logic in `refundCredits` reverses deductions by subtracting from `monthlyUsed` first, then overflow to `bonusCredits` -- but this reversal order assumes the original deduction used monthly credits first, which is true only if no concurrent deduction happened in between.
- Safe modification: Always test with: (1) sufficient monthly credits, (2) only bonus credits, (3) mixed monthly + bonus, (4) concurrent requests, (5) cancel during generation.
- Test coverage: `tests/lib/credits.test.ts` exists but uses heavily mocked DB -- doesn't test the actual SQL atomicity.

**History ID Remapping:**
- Files: `components/aso-kitchen.tsx` (lines 388-395)
- Why fragile: For root generations, the client creates a history item with a client UUID, then replaces it with the server generation ID after the API responds. This involves deleting the old item and adding a new one. If any code between creation and remapping references the old ID, it will point to a deleted item.
- Safe modification: Trace all uses of `state.activeHistoryId` to ensure they handle the ID swap correctly.
- Test coverage: None.

**Tree State Synchronization:**
- Files: `components/aso-kitchen.tsx` (lines 102-134), `lib/workspace-context.tsx`
- Why fragile: Three separate `useEffect` hooks sync `genResults`, `genGenerating`, and `genError` from the `useGeneration` hook into the tree node identified by `generatingNodeIdRef.current`. If the ref is stale or null, updates go nowhere. The flat `results`/`generating`/`error` state is also kept in sync "for compat", creating dual state that can diverge.
- Safe modification: Any change to tree node state should be tested with multi-node trees (branch from result, then refine).
- Test coverage: None.

## Scaling Limits

**localStorage History Cache:**
- Current capacity: 200 items max, with aggressive eviction.
- Limit: localStorage has a ~5MB limit per origin. With tree snapshots and thumbnail data URLs, items can be large. The `saveHistory` function already handles `QuotaExceededError` by halving the stored items.
- Scaling path: Remove localStorage caching entirely once server-synced history is stable. Use it only as a write-through cache for offline resilience, not as primary storage.

**Concurrent Generation Guard:**
- Current capacity: 1 concurrent generation per user (10-minute window).
- Limit: The guard queries `generationResults` joined with `generations` on every request. With many results, this query could slow down.
- Scaling path: Add an index on `(userId, status, createdAt)` if not already present. Consider a Redis-based lock instead of DB query.

## Dependencies at Risk

**Replicate API (google/nano-banana-2):**
- Risk: Single external dependency for core functionality. If the model is deprecated or API changes, all generation stops.
- Impact: Complete feature outage for icon generation.
- Migration plan: The model name is referenced in `lib/replicate.ts`. Abstract model selection to support fallbacks or alternative providers.

## Missing Critical Features

**No Error Monitoring/Alerting:**
- Problem: All errors go to `console.error`. No Sentry, DataDog, or similar error tracking.
- Blocks: Cannot detect production issues proactively. Must wait for user reports.

**No Structured Logging:**
- Problem: 46 `console.log/error/warn` calls across the codebase. No log levels, no correlation IDs, no structured format.
- Blocks: Difficult to debug production issues. Cannot correlate a user's request across multiple log entries.

**No Database Migrations CI Check:**
- Problem: Schema changes via `db:push` are guarded against production, but there is no CI step to verify migrations are up-to-date or that schema changes don't break existing data.
- Blocks: Risk of schema drift between environments.

## Test Coverage Gaps

**No Component Tests:**
- What's not tested: All React components (`components/aso-kitchen.tsx`, `components/composer.tsx`, `components/workspace.tsx`, etc.) have zero test coverage.
- Files: `components/*.tsx`
- Risk: UI regressions go unnoticed. The orchestrator component (`aso-kitchen.tsx`) is especially critical.
- Priority: High -- the orchestrator manages all business logic flows on the client.

**No E2E Tests:**
- What's not tested: Full user flows (sign in, generate, upscale, download, billing).
- Files: No Playwright/Cypress setup detected.
- Risk: Integration issues between client and API routes are only caught manually.
- Priority: Medium -- manual testing covers this currently, but doesn't scale.

**API Route Tests Are Shallow:**
- What's not tested: Only 7 test files exist (`tests/api/generate.test.ts`, `tests/api/stripe-webhook.test.ts`, `tests/lib/credits.test.ts`, `tests/lib/rate-limit-redis.test.ts`, `tests/lib/security.test.ts`, `tests/lib/stripe.test.ts`, `tests/lib/validation.test.ts`). Missing tests for: `/api/poll`, `/api/history`, `/api/download`, `/api/upscale`, `/api/remove-bg`, `/api/account/delete`, `/api/keys`, `/api/v1/generate`.
- Files: `tests/`
- Risk: Billing-critical routes (account deletion, webhook handlers) have some coverage but with heavily mocked DB (`vi.fn((): any => ...)`), so actual query logic isn't verified.
- Priority: High for `/api/account/delete` (data loss risk) and `/api/v1/generate` (public API).

**History/Storage Logic Untested:**
- What's not tested: `lib/storage.ts`, `lib/use-history-v2.ts`, `lib/tree-utils.ts` -- localStorage caching, server sync, tree node snapshot conversion.
- Files: `lib/storage.ts`, `lib/use-history-v2.ts`, `lib/tree-utils.ts`
- Risk: Data loss or corruption during history loading/saving. The tree-to-snapshot conversion is complex and easy to break.
- Priority: Medium -- bugs here cause UX issues but not data loss (server is source of truth).

---

*Concerns audit: 2026-03-06*
