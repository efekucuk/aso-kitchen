# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ASO Kitchen is a conversational AI icon generator with a modern Gemini/ChatGPT-style UX. It generates and remixes mobile app icons using Google's Nano Banana 2 (Gemini 3.1 Flash Image) via Replicate. Mode is inferred from user input: attach an image + type → remix, attach + select season → liveops, text only → create from scratch. See `README.md` for a full walkthrough of the architecture and setup.

Future ASO tools (Screenshots, Description) are stubbed in the sidebar tool nav.

## Tech Stack

- **Framework:** Next.js 16 (App Router), TypeScript
- **Styling:** Tailwind CSS v4 + shadcn/ui (new-york style, neutral base)
- **Fonts:** Space Grotesk (sans) + JetBrains Mono (mono) via next/font
- **AI:** Replicate API (`google/nano-banana-2` for generation, `lucataco/remove-bg` for background removal)
- **Auth:** Auth.js v5 (NextAuth) — Google OAuth, JWT strategy, DrizzleAdapter
- **DB:** Railway Postgres + Drizzle ORM
- **Redis:** Upstash (`@upstash/ratelimit`) — global rate limiting, tiered by plan
- **Images:** Cloudflare R2 (S3-compatible, `@aws-sdk/client-s3`)
- **Payments:** Stripe (Checkout + Customer Portal + Webhooks)
- **App Data:** Apple iTunes Lookup API
- **Animations:** Framer Motion (`motion/react`)
- **Storage:** DB primary, localStorage as cache + one-time migration
- **Testing:** Vitest + @testing-library/react
- **CI/CD:** GitHub Actions

## Common Commands

```bash
npm run dev          # Start dev server
npm run build        # Production build
npm run lint         # Run ESLint
npm run test         # Run tests (watch mode)
npm run test:run     # Run tests (single run)
npm run test:coverage # Run tests with coverage
npm run db:generate  # Generate Drizzle migrations (safe, local files only)
npm run db:migrate   # Run migrations (GUARDED — blocked against prod)
npm run db:push      # Push schema to DB (GUARDED — blocked against prod)
npm run db:studio    # Open Drizzle Studio (read-only, safe)
npx shadcn@latest add <component>  # Add shadcn/ui component
```

### DB Safety Guard

`db:push` and `db:migrate` are protected by `scripts/db-guard.mjs`. If `DATABASE_URL` points to a known production host (Railway), the command is **blocked** unless you explicitly set `ALLOW_DB_PUSH=true`. Production hosts are listed in the `PRODUCTION_HOSTS` array in that script. To override:

```bash
ALLOW_DB_PUSH=true npm run db:push
```

## Environment Variables

```bash
# DB (Railway Postgres)
DATABASE_URL=postgresql://...

# Auth (Auth.js v5)
NEXTAUTH_URL=https://aso.kitchen
NEXTAUTH_SECRET=<openssl rand -base64 32>
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...

# Redis (Upstash)
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...

# Storage (Cloudflare R2)
R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET_NAME=aso-kitchen
R2_PUBLIC_URL=https://pub-<hash>.r2.dev

# Payments (Stripe)
STRIPE_SECRET_KEY=sk_...
STRIPE_PUBLISHABLE_KEY=pk_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_PRO_MONTHLY=price_...
STRIPE_PRICE_PRO_YEARLY=price_...
STRIPE_PRICE_STUDIO_MONTHLY=price_...
STRIPE_PRICE_STUDIO_YEARLY=price_...
STRIPE_PRICE_TOPUP_25=price_...

# Existing
REPLICATE_API_TOKEN=r8_...
```

## Architecture

### Layout (Conversational style)

```
┌─ SidebarProvider ───────────────────────────────────────┐
│ ┌── AppSidebar ──┐  ┌── SidebarInset ────────────────┐ │
│ │ ASO Kitchen     │  │ Header (tool name + trigger)   │ │
│ │ [ToolNav]       │  ├────────────────────────────────┤ │
│ │  > Icons        │  │ WelcomeScreen (empty state)    │ │
│ │    Screenshots  │  │   OR                           │ │
│ │    Description  │  │ Results (full-width hero)      │ │
│ │ [+ New]         │  │                                │ │
│ │ [Search]        │  │                                │ │
│ │ [History list]  │  │ Composer (pinned bottom)       │ │
│ │                 │  │ [+attach] [input] [Send/Stop]  │ │
│ │                 │  │ [Season] [Settings]            │ │
│ └─────────────────┘  └────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

### API Routes

```
# Auth
GET/POST /api/auth/[...nextauth] → Auth.js handler

# Generation (all require auth + credits)
POST /api/generate          → Auth + credits + Replicate + R2 upload
POST /api/generate/cancel   → Cancel generation, refund credits
POST /api/upscale           → Re-generate at higher resolution (1 credit)
POST /api/remove-bg         → Background removal (no credit cost)
GET  /api/poll/[id]         → Poll Replicate prediction status

# History (server-synced)
GET  /api/history           → Paginated history (Free: 24h, Paid: unlimited)
GET  /api/history/[id]      → Single generation
PATCH /api/history/[id]     → Update label/favorite
DELETE /api/history/[id]    → Delete generation
POST /api/history/migrate   → One-time localStorage → DB migration

# Usage & Billing
GET  /api/usage             → Credit balance, plan, recent transactions
POST /api/stripe/checkout   → Create Stripe Checkout session (subscription or top-up)
POST /api/stripe/portal     → Create Customer Portal session
POST /api/stripe/webhook    → Stripe webhook handler (signature-verified)

# API Keys (Studio only)
GET  /api/keys              → List API keys
POST /api/keys              → Create API key
DELETE /api/keys?id=...     → Revoke API key

# Public API (Studio only, API key auth)
POST /api/v1/generate       → Generate via API key (60 req/min)

# Data
GET  /api/lookup            → iTunes Lookup API (app data + icons)
```

### Key Files

- `lib/db/index.ts` — Drizzle client singleton (pg Pool)
- `lib/db/schema.ts` — All DB tables: users, accounts, sessions, subscriptions, credit_balances, credit_transactions, generations, generation_results, user_settings, api_keys
- `lib/auth.ts` — Auth.js v5 config: Google provider, DrizzleAdapter, JWT callbacks
- `lib/auth-types.ts` — NextAuth type augmentations (session.user.id, .plan)
- `lib/credits.ts` — Credit system: checkCredits, deductCredits (atomic), refundCredits, getUsage
- `lib/api-auth.ts` — requireAuth() helper for API routes
- `lib/rate-limit-redis.ts` — Upstash rate limiter: tiered by plan (free/pro/studio/poll/lookup)
- `lib/r2.ts` — Cloudflare R2 client: uploadImageFromUrl, deleteImage
- `lib/stripe.ts` — Stripe client: checkout, portal, customer management
- `lib/api-keys.ts` — API key generation (SHA-256 hashed), validation, revocation
- `lib/security.ts` — CSRF validation, prompt sanitization, security headers
- `middleware.ts` — Auth guard, CSRF, security headers, API key routing
- `components/aso-kitchen.tsx` — Root orchestrator: WorkspaceProvider + all handlers
- `components/workspace.tsx` — Main content area: welcome screen, results, composer
- `components/composer.tsx` — Bottom-pinned input bar: attach, type, send/stop, chips
- `components/welcome-screen.tsx` — Empty state with quick-start cards
- `components/settings-popover.tsx` — Generation settings popover
- `components/settings-dialog.tsx` — Settings modal with API Keys tab (Studio)
- `components/usage-dialog.tsx` — Live usage & billing from /api/usage + Stripe
- `components/app-sidebar.tsx` — History sidebar with session data + sign out
- `lib/workspace-context.tsx` — React Context + useReducer for workspace state
- `lib/use-generation.ts` — Generate + poll + upscale with AbortController + cancel
- `lib/use-history-v2.ts` — Server-synced history: API fetch + localStorage cache + migration
- `lib/validation.ts` — Request validation for generate, upscale, App Store URLs
- `lib/infer-mode.ts` — Mode inference (create/remix/liveops/refinement)
- `lib/prompts.ts` — All prompt templates
- `lib/replicate.ts` — Replicate API helpers
- `lib/types.ts` — All TypeScript types
- `components/ui/` — shadcn/ui (auto-generated, don't edit manually)

### Data Flow

1. User signs in via Google OAuth → JWT session with `user.id` and `plan`
2. User types in `Composer` and/or attaches an image → state updated in `WorkspaceContext`
3. On send, `aso-kitchen.tsx` calls `inferGenerateParams(state)` to determine mode
4. `generate()` POSTs to `/api/generate` with AbortController signal
5. API route: auth → rate limit → credit check → Replicate → R2 upload → credit deduction → DB record
6. Client polls incomplete predictions via `/api/poll/[id]` every 2s (abort-safe)
7. On success, item saved to history (DB + localStorage cache)
8. User can cancel (Stop button) → AbortController aborts, server refunds credits
9. User can refine by typing again (conversational refinement)
10. Upscale re-generates at higher resolution (1 credit) via `/api/upscale`

### Database Schema (`lib/db/schema.ts`)

All tables use text UUIDs as primary keys. Auth tables follow Auth.js conventions.

| Table | Purpose | Key columns |
|-------|---------|-------------|
| `users` | User accounts (Auth.js) | id, email, name, image, plan (free/pro/studio) |
| `accounts` | OAuth accounts (Auth.js) | userId, provider, providerAccountId, access_token |
| `sessions` | Sessions (Auth.js) | sessionToken, userId, expires |
| `verification_tokens` | Email verification (Auth.js) | identifier, token, expires |
| `subscriptions` | Stripe subscriptions | userId, plan, billingInterval, status, stripeCustomerId, stripeSubscriptionId, currentPeriodStart/End |
| `credit_balances` | Per-user credit pool | userId, monthlyCredits, monthlyUsed, bonusCredits, cycleResetAt |
| `credit_transactions` | Credit audit log | userId, amount (+/-), type (generation/topup/reset/refund), generationId |
| `generations` | Generation jobs | userId, mode, tool, status, creditsCost, input (JSONB), label, favorite |
| `generation_results` | Individual images per generation | generationId, predictionId, status, imageUrl (R2), replicateUrl, resolution |
| `user_settings` | User preferences | userId, defaultBatchSize, defaultStylePreset |
| `api_keys` | Studio API keys (SHA-256 hashed) | userId, hashedKey, name, prefix, revoked, expiresAt |
| `processed_webhook_events` | Stripe webhook idempotency | stripeEventId, eventType, processedAt |

Relationships: All user-owned tables cascade on delete. `generation_results` cascade on `generations` delete.

### Credit System

- Atomic deduction via SQL WHERE guard (prevents overdraw under concurrency)
- Deduction order: monthly credits first, then bonus credits
- Refund on cancel/failure
- Auto-reset on billing cycle date
- 1 credit = 1 image. Batch of 3 = 3 credits.

### Rate Limiting (Redis-backed, fail-closed)

Rate limiting uses Upstash Redis with sliding window. If Redis is unavailable, requests are **denied** (fail-closed for security).

| Tier | Limit | Used by |
|------|-------|---------|
| Free | 10 req/min | Generation, upscale, remove-bg (free users) |
| Pro | 30 req/min | Generation, upscale, remove-bg (pro users) |
| Studio | 60 req/min | Generation, upscale, remove-bg (studio users) |
| Polling | 100 req/min | `/api/poll/[id]` (all plans) |
| Lookup | 20 req/min | `/api/lookup` (all plans) |
| General | 60 req/min | `/api/history`, `/api/usage` (all plans) |

### Pricing Model

| | Free | Pro ($19/mo) | Studio ($39/mo) |
|---|---|---|---|
| Credits/month | 10 | 75 | 200 |
| Top-ups | No | $5/25 credits | $5/25 credits |
| Seasonal themes | 1 (Halloween) | All | All |
| History | 24 hours | Unlimited | Unlimited |
| API access | No | No | Yes (60 req/min) |

### Mode Inference (`lib/infer-mode.ts`)

- Image + seasonal theme → liveops
- Image + text → remix
- Existing results + text (no new image) → refinement (remix from first succeeded result)
- Text only → create (parses app name from "called X" / "named X" patterns)

### Resolution Strategy

Default generation at `1K`. Users can upscale individual results to `2K` or `4K` on demand. Valid Replicate values: `"1K"`, `"2K"`, `"4K"` only.

## Keyboard Shortcuts

- `Enter` — Send (in composer, when valid)
- `Shift+Enter` — Newline in composer
- `Cmd+N` — New generation (clear workspace)

## Design Conventions

- Dark mode only (OKLch color space), primary accent: brand green `#20B870` / `oklch(0.691 0.160 155.961)`
- Notion/Linear aesthetic — clean, spacious, tool-like feel
- Animations: subtle and fast (150–300ms), spring-based tab transitions
- Transparent PNG output with checkerboard preview pattern (`.checkerboard` CSS class)
- All UI components from shadcn/ui — use the existing component library

## Replicate API Notes

- Model: `google/nano-banana-2` — always `aspect_ratio: "1:1"`, `output_format: "png"`
- Resolution param: `"0.5K"`, `"1K"`, `"2K"`, `"4K"`
- Background removal: `lucataco/remove-bg` model, applied post-generation
- Batch generation: separate parallel API calls with prompt variation suffixes
- iTunes icon URLs: replace `512x512bb` with `1024x1024bb` for high-res

## Security

- All API routes require auth (middleware.ts)
- CSRF origin validation on POST/PUT/DELETE/PATCH
- Stripe webhook signature verified
- API keys hashed with SHA-256, never stored plaintext
- Rate limiting on all endpoints (Redis-backed, fail-closed)
- Image ownership verification on upscale and remove-bg (R2 path check + DB lookup)
- Security headers: X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy
- Drizzle ORM uses parameterized queries (SQL injection safe)
- DB safety guard blocks `db:push`/`db:migrate` against production (see `scripts/db-guard.mjs`)

## Deployment

The app uses client-side polling for Replicate predictions (not `Prefer: wait`), so it can run on any serverless platform without hitting function timeout limits.
