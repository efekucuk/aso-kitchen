# External Integrations

**Analysis Date:** 2026-03-06

## APIs & External Services

**AI Image Generation (Replicate):**
- **google/nano-banana-2** - Primary icon generation model
  - Client: Raw `fetch()` to Replicate REST API (`lib/replicate.ts`)
  - Endpoint: `https://api.replicate.com/v1/models/google/nano-banana-2/predictions`
  - Auth: `REPLICATE_API_TOKEN` (Bearer token)
  - Always: `aspect_ratio: "1:1"`, `output_format: "png"`
  - Resolution: `"1K"` (default), `"2K"`, `"4K"` for upscale
  - Uses `Prefer: wait=60` header for synchronous response
  - Retry: 2 retries with exponential backoff, no retry on 4xx errors
  - Polling: `GET /v1/predictions/{id}` for async predictions

- **lucataco/remove-bg** - Background removal
  - Client: Raw `fetch()` to Replicate REST API (`lib/replicate.ts`)
  - Endpoint: `https://api.replicate.com/v1/predictions` (version-pinned)
  - Version: `95fcc2a26d3899cd6c2691c900465aaeff466285a65c14638cc5f36f34befaf1`
  - Polls up to 7 times at 2s intervals if not immediately complete

**Apple App Store Data:**
- **iTunes Lookup API** - Fetches app metadata and icons
  - Client: Raw `fetch()` in `app/api/lookup/route.ts`
  - Endpoint: `https://itunes.apple.com/lookup?id={appId}`
  - Cache: Next.js `revalidate: 3600` (1 hour)
  - Returns: app name, icon URL (upscaled to 1024x1024), description, genre, rating
  - Rate limited: 20 req/min per user

**Email Alerts (Resend):**
- **Resend** - Transactional email for system alerts
  - Client: Raw `fetch()` to REST API (`lib/alert.ts`)
  - Endpoint: `https://api.resend.com/emails`
  - Auth: `RESEND_API_KEY` (Bearer token)
  - From: `ALERT_FROM_EMAIL` (default: `alerts@aso.kitchen`)
  - To: `ADMIN_EMAILS` (comma-separated)
  - Used by circuit breaker for trip/recovery notifications
  - Fire-and-forget (never throws), falls back to `console.log` if unconfigured

## Data Storage

**Primary Database:**
- PostgreSQL 16 (Alpine image for local dev)
  - Production host: Railway
  - Connection: `DATABASE_URL` env var
  - Client: Drizzle ORM (`lib/db/index.ts`) over `pg` Pool
  - Pool config: max 3 connections, 20s idle timeout, 5s connect timeout
  - Schema: `lib/db/schema.ts` (11 tables, all text UUID primary keys)
  - Migrations: `drizzle/` directory, managed by Drizzle Kit
  - Local dev: Docker Compose (`docker-compose.yml`, user: `postgres`, pass: `dev`, db: `asokitchen`)
  - Safety guard: `scripts/db-guard.mjs` blocks destructive operations against production hosts

**Database Tables:**
| Table | Purpose |
|-------|---------|
| `users` | User accounts (Auth.js managed) |
| `accounts` | OAuth provider accounts |
| `sessions` | Auth sessions |
| `verification_tokens` | Email verification |
| `subscriptions` | Stripe subscription state |
| `credit_balances` | Per-user credit pool (monthly + bonus) |
| `credit_transactions` | Credit audit log |
| `generations` | Generation jobs with input/mode/status |
| `generation_results` | Individual images per generation |
| `user_settings` | User preferences (batch size, style preset) |
| `api_keys` | Studio API keys (SHA-256 hashed) |
| `processed_webhook_events` | Stripe webhook idempotency |
| `admin_audit_log` | Admin action audit trail |

**File Storage:**
- Cloudflare R2 (S3-compatible)
  - Client: AWS SDK S3Client (`lib/r2.ts`)
  - Auth: `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
  - Bucket: `R2_BUCKET_NAME` (default: `aso-kitchen`)
  - Public URL: `R2_PUBLIC_URL` (legacy, transitioning to presigned URLs)
  - Key pattern: `generations/{userId}/{generationId}/{index}.png`
  - Operations: upload from URL, upload buffer, delete, presigned GET URLs
  - Presigned URL cache: In-memory `Map` with 5-minute buffer before expiry
  - Cache-Control: `private, max-age=31536000, immutable`

**Caching:**
- Upstash Redis (REST-based)
  - Client: `@upstash/redis` (`lib/rate-limit-redis.ts`, `lib/circuit-breaker.ts`)
  - Auth: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
  - Used for: rate limiting (sliding window), circuit breaker state, killswitch
  - Circuit breaker keys: `cb:consecutive_failures`, `cb:trip_metadata`, `cb:was_tripped`, `killswitch:global_generation_disabled`
  - Fail-closed on Redis unavailability (requests denied)

## Authentication & Identity

**Auth Provider:**
- Auth.js v5 (NextAuth) with JWT strategy
  - Config: `lib/auth.ts`
  - Type augmentations: `lib/auth-types.ts`
  - Adapter: `@auth/drizzle-adapter` (Drizzle tables)
  - Provider: Google OAuth only
  - Auth env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`
  - JWT enrichment: `user.id`, `user.plan` (from DB), `user.isAdmin` (from `ADMIN_EMAILS`)
  - Custom pages: `/auth/signin`, `/auth/error`
  - On user creation: initializes `credit_balances` with 10 monthly credits

**API Key Auth (Studio plan only):**
- Custom implementation in `lib/api-keys.ts`
- Key format: `ask_` + 40 hex chars (SHA-256 hashed for storage)
- Routes: `POST /api/v1/generate` (Bearer token auth)
- Middleware skips CSRF for `/api/v1/` routes (external API calls)

**Middleware (`middleware.ts`):**
- Auth guard on all non-public routes
- CSRF origin validation on state-changing methods (POST/PUT/DELETE/PATCH)
- Security headers (HSTS, X-Frame-Options, etc.)
- Admin route protection via `ADMIN_EMAILS` env var
- Public paths: `/auth/signin`, `/auth/error`, `/api/auth`, `/api/stripe/webhook`, `/terms`, `/privacy`

## Payments & Billing

**Stripe:**
- Client: `stripe` SDK v20 (`lib/stripe.ts`)
- Auth: `STRIPE_SECRET_KEY`

**Checkout Sessions:**
- Subscriptions: `mode: "subscription"` for Pro/Studio plans
- Top-ups: `mode: "payment"` for credit purchases (25/60/150 credits)
- Route: `POST /api/stripe/checkout`

**Customer Portal:**
- Route: `POST /api/stripe/portal`
- Manages subscription changes, payment methods, invoices

**Interval Switching:**
- Route: `POST /api/stripe/switch-interval`
- Swaps monthly/yearly with proration

**Cancellation:**
- Route: `POST /api/stripe/cancel`

**Webhook Handler (`app/api/stripe/webhook/route.ts`):**
- Endpoint: `POST /api/stripe/webhook`
- Signature verification: `STRIPE_WEBHOOK_SECRET`
- Idempotency: `processed_webhook_events` table with `onConflictDoNothing`
- Events handled:
  - `checkout.session.completed` - New subscription or top-up
  - `customer.subscription.updated` - Plan changes, cancellation scheduling
  - `customer.subscription.deleted` - Downgrade to free
  - `invoice.payment_succeeded` - Monthly credit reset on renewal
  - `invoice.payment_failed` - Mark subscription past_due

**Price IDs (env vars):**
- `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_YEARLY`
- `STRIPE_PRICE_STUDIO_MONTHLY`, `STRIPE_PRICE_STUDIO_YEARLY`
- `STRIPE_PRICE_TOPUP_25`, `STRIPE_PRICE_TOPUP_60`, `STRIPE_PRICE_TOPUP_150`

## Rate Limiting

**Implementation:** Upstash Redis sliding window (`lib/rate-limit-redis.ts`)

| Tier | Limit | Prefix | Used By |
|------|-------|--------|---------|
| Free | 10 req/min | `rl:free` | Generation, upscale, remove-bg |
| Pro | 30 req/min | `rl:pro` | Generation, upscale, remove-bg |
| Studio | 60 req/min | `rl:studio` | Generation, upscale, remove-bg |
| Poll | 100 req/min | `rl:poll` | `/api/poll/[id]` |
| Lookup | 20 req/min | `rl:lookup` | `/api/lookup` |
| General | 60 req/min | `rl:general` | `/api/history`, `/api/usage` |

**Behavior:** Fail-closed (deny on Redis error)

## Circuit Breaker

**Implementation:** Redis-backed automatic killswitch (`lib/circuit-breaker.ts`)
- Threshold: 5 consecutive all-fail generation batches
- Cooldown: 10 minutes (auto-recovery via Redis TTL)
- Key: `killswitch:global_generation_disabled`
- Failure window: 30 minutes (sliding TTL on counter)
- Alerts admin via Resend on trip and recovery
- Logs to `admin_audit_log` table

## Monitoring & Observability

**Error Tracking:**
- None (console.error only)

**Logs:**
- `console.log` / `console.error` (Vercel captures these)
- Admin audit log in database (`admin_audit_log` table)

**Alerting:**
- Resend email alerts for circuit breaker events (`lib/alert.ts`)

## CI/CD & Deployment

**Hosting:**
- Vercel (production deployment)
- Domain: `aso.kitchen`

**CI Pipeline (`.github/workflows/ci.yml`):**
- Trigger: Push to `main` or PR against `main`
- Concurrency: cancels in-progress runs for same ref
- Jobs:
  1. **Lint & Type Check** - `npm run lint` + `npx tsc --noEmit`
  2. **Test** - `npm run test:run`
  3. **Security Audit** - `npm audit --omit=dev --audit-level=high` (continue-on-error)
  4. **Build** - `npm run build` (depends on lint + test passing)
- Node version: 20 (all jobs)
- Build job uses dummy env vars for compilation

## Image Proxy

**Route:** `GET /api/proxy-image`
- File: `app/api/proxy-image/route.ts`
- Proxies images from allowed hosts: `replicate.delivery`, `pbxt.replicate.delivery`, `*.r2.cloudflarestorage.com`
- 50MB size limit
- 1-hour private cache

## Environment Configuration

**Required env vars:**
- `DATABASE_URL` - PostgreSQL connection string
- `NEXTAUTH_URL` - App URL for Auth.js
- `NEXTAUTH_SECRET` - JWT signing secret
- `GOOGLE_CLIENT_ID` - Google OAuth client ID
- `GOOGLE_CLIENT_SECRET` - Google OAuth client secret
- `UPSTASH_REDIS_REST_URL` - Redis endpoint
- `UPSTASH_REDIS_REST_TOKEN` - Redis auth token
- `R2_ENDPOINT` - Cloudflare R2 S3 endpoint
- `R2_ACCESS_KEY_ID` - R2 access key
- `R2_SECRET_ACCESS_KEY` - R2 secret key
- `R2_BUCKET_NAME` - R2 bucket name
- `R2_PUBLIC_URL` - R2 public URL (legacy)
- `STRIPE_SECRET_KEY` - Stripe API key
- `STRIPE_PUBLISHABLE_KEY` - Stripe public key
- `STRIPE_WEBHOOK_SECRET` - Webhook signature verification
- `STRIPE_PRICE_PRO_MONTHLY` - Stripe price ID
- `STRIPE_PRICE_PRO_YEARLY` - Stripe price ID
- `STRIPE_PRICE_STUDIO_MONTHLY` - Stripe price ID
- `STRIPE_PRICE_STUDIO_YEARLY` - Stripe price ID
- `STRIPE_PRICE_TOPUP_25` - Stripe price ID
- `STRIPE_PRICE_TOPUP_60` - Stripe price ID
- `STRIPE_PRICE_TOPUP_150` - Stripe price ID
- `REPLICATE_API_TOKEN` - Replicate API token

**Optional env vars:**
- `ADMIN_EMAILS` - Comma-separated admin email addresses
- `RESEND_API_KEY` - Resend API key for email alerts
- `ALERT_FROM_EMAIL` - Alert sender address (default: `alerts@aso.kitchen`)
- `ALLOW_DB_PUSH` - Set to `true` to allow DB push against production

**Secrets location:**
- Vercel environment variables (production/preview)
- Local `.env` file (development, gitignored)
- `.env.preview` and `.env.production` exist (likely Vercel-managed references)

## Webhooks & Callbacks

**Incoming:**
- `POST /api/stripe/webhook` - Stripe webhook events (signature-verified, idempotent)

**Outgoing:**
- Resend email API calls (circuit breaker alerts, fire-and-forget)

---

*Integration audit: 2026-03-06*
