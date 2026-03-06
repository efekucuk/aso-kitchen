# Architecture

**Analysis Date:** 2026-03-06

## Pattern Overview

**Overall:** Next.js App Router monolith with conversational AI UX pattern

**Key Characteristics:**
- Single-page app feel: one root page (`app/page.tsx`) renders the entire icon generation workspace
- Client-side state via React Context + useReducer (`WorkspaceProvider`), server state via API routes
- Optimistic UI with client-side polling for async AI generation results
- Tree-based generation model: each generation creates a node, refinements/upscales branch from existing nodes
- Credits-gated API with atomic deduction before external calls, refund on failure

## Layers

**Middleware Layer:**
- Purpose: Auth gating, CSRF validation, security headers, admin access control
- Location: `middleware.ts`
- Contains: Auth checks (via Auth.js `auth()` wrapper), origin validation, security header injection, admin email check
- Depends on: `lib/auth.ts`
- Used by: All incoming requests (matched by config pattern)

**API Layer:**
- Purpose: Server-side business logic, external service orchestration
- Location: `app/api/`
- Contains: Route handlers (Next.js Route Handlers) for generation, billing, history, admin
- Depends on: `lib/` services (credits, rate-limit, replicate, r2, stripe, validation, security)
- Used by: Client-side hooks via `fetch()`

**Service Layer:**
- Purpose: Reusable server-side business logic modules
- Location: `lib/`
- Contains: Auth, credits, rate limiting, R2 storage, Stripe billing, Replicate AI, validation, error handling, API key management, circuit breaker, kill switch
- Depends on: `lib/db/` (Drizzle ORM), external SDKs (Stripe, AWS S3, Upstash Redis, Replicate)
- Used by: API routes

**Data Layer:**
- Purpose: Database schema, client, and query interface
- Location: `lib/db/`
- Contains: Drizzle ORM schema (`schema.ts`), database client singleton (`index.ts`)
- Depends on: PostgreSQL (Railway), `pg` driver
- Used by: All service modules

**Client Orchestration Layer:**
- Purpose: Root component that wires state, hooks, and UI together
- Location: `components/aso-kitchen.tsx`
- Contains: Generation flow coordination, history management, upscale/retry/cancel handlers, Stripe redirect handling, pending generation recovery
- Depends on: `lib/workspace-context.tsx`, `lib/use-generation.ts`, `lib/use-history-v2.ts`, `lib/infer-mode.ts`, `lib/use-usage.tsx`
- Used by: `app/page.tsx`

**State Layer:**
- Purpose: Client-side workspace state management
- Location: `lib/workspace-context.tsx`
- Contains: `WorkspaceState` interface, `useReducer`-based state with 30+ action types, `WorkspaceProvider` context
- Depends on: `lib/types.ts`
- Used by: All client components via `useWorkspace()` hook

**UI Component Layer:**
- Purpose: Presentational and interactive UI components
- Location: `components/`
- Contains: Workspace, Composer, Sidebar, ResultGrid, GenerationTree, Dialogs, etc.
- Depends on: `components/ui/` (shadcn/ui primitives), `lib/workspace-context.tsx`
- Used by: `components/aso-kitchen.tsx`

**UI Primitives Layer:**
- Purpose: Base design system components (shadcn/ui)
- Location: `components/ui/`
- Contains: Auto-generated shadcn/ui components (button, dialog, popover, sidebar, etc.)
- Depends on: Radix UI, Tailwind CSS, class-variance-authority
- Used by: All application components

## Data Flow

**Icon Generation Flow:**

1. User types prompt and/or attaches image in `Composer` component
2. On send, `aso-kitchen.tsx` calls `inferGenerateParams(state)` to determine mode (create/remix/liveops)
3. A `TreeNode` is created in workspace state with `status: "processing"` results
4. History item is eagerly persisted (client UUID) so it survives page refresh
5. `useGeneration.generate()` POSTs to `/api/generate` with AbortController
6. API route pipeline: `requireAuth()` -> `checkRateLimit()` -> `isGenerationBlocked()` -> `validateGenerateRequest()` -> `deductCredits()` (atomic, pre-deduct) -> concurrent generation guard -> `createPrediction()` (Replicate) -> `uploadImageFromUrl()` (R2) -> refund failed predictions -> persist to DB
7. Client receives initial results with prediction IDs
8. `pollIncomplete()` polls `/api/poll/[id]` every 2s for processing predictions (up to 60 attempts)
9. On completion, tree node is updated, history item is finalized with server generation ID, label is persisted to DB

**Auth Flow:**

1. User visits app -> middleware checks auth -> redirects to `/auth/signin` if unauthenticated
2. User clicks Google OAuth -> Auth.js handles flow via `/api/auth/[...nextauth]`
3. On first sign-up, `createUser` event initializes `credit_balances` with 10 monthly credits
4. JWT callback fetches user plan from DB, injects `user.id` and `plan` into token
5. Session callback exposes `user.id`, `plan`, `isAdmin` to client

**Billing Flow:**

1. User opens `UsageDialog` -> fetches `/api/usage` for credit balance and plan info
2. Checkout: POST `/api/stripe/checkout` creates Stripe Checkout session -> redirect to Stripe
3. Stripe webhook (`/api/stripe/webhook`) processes events: `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated/deleted`
4. Webhook updates `subscriptions` table, `users.plan`, and `credit_balances.monthlyCredits`
5. Webhook idempotency via `processed_webhook_events` table

**State Management:**
- Client state: `useReducer` in `WorkspaceContext` (composer input, attachments, generation tree, UI flags)
- Server state: PostgreSQL via Drizzle ORM (users, generations, credits, subscriptions)
- Cache layer: localStorage used as cache for history items (`use-history-v2.ts`), with one-time migration from legacy localStorage-only storage
- Usage state: `UsageProvider` context wraps credit balance polling (`lib/use-usage.tsx`)

## Key Abstractions

**TreeNode:**
- Purpose: Represents a single generation step in a branching tree of refinements
- Examples: `lib/types.ts` (TreeNode, TreeNodeSnapshot), `lib/tree-utils.ts`
- Pattern: Flat array of nodes with `parentId` references, rendered as tree by `components/generation-tree.tsx`

**WorkspaceState:**
- Purpose: Complete client-side state for the icon generation workspace
- Examples: `lib/workspace-context.tsx`
- Pattern: React Context + useReducer with typed action union (30+ actions)

**Credit System:**
- Purpose: Metered usage with atomic deduction preventing overdraw
- Examples: `lib/credits.ts`
- Pattern: SQL WHERE guard on UPDATE (deduct only if sufficient), monthly auto-reset, bonus credits pool

**Error Handling (ErrorCode):**
- Purpose: Structured API errors with client-friendly messages
- Examples: `lib/errors.ts`
- Pattern: Enum-based error codes, `apiError()` helper returns typed NextResponse, `getFriendlyError()` maps codes to user messages on client

**Mode Inference:**
- Purpose: Automatically determine generation mode from workspace state
- Examples: `lib/infer-mode.ts`
- Pattern: Priority-based inference: image+theme=liveops, image+text=remix, results+text=refinement, text-only=create

## Entry Points

**Main App:**
- Location: `app/page.tsx` -> `components/aso-kitchen.tsx`
- Triggers: User navigates to `/`
- Responsibilities: Renders the entire workspace (sidebar + header + content + composer)

**Auth Pages:**
- Location: `app/auth/signin/page.tsx`, `app/auth/error/page.tsx`
- Triggers: Unauthenticated user redirect, OAuth error
- Responsibilities: Google OAuth sign-in UI, error display

**Admin Panel:**
- Location: `app/admin/page.tsx`, `app/admin/users/page.tsx`, `app/admin/users/[id]/page.tsx`, `app/admin/system/page.tsx`
- Triggers: Admin user navigates to `/admin`
- Responsibilities: User management, system stats, kill switch, audit log

**API Routes (Core):**
- Location: `app/api/generate/route.ts` - Icon generation (auth + credits + Replicate + R2)
- Location: `app/api/upscale/route.ts` - Re-generate at higher resolution
- Location: `app/api/remove-bg/route.ts` - Background removal
- Location: `app/api/poll/[id]/route.ts` - Poll Replicate prediction status
- Location: `app/api/history/route.ts` - Paginated history list
- Location: `app/api/history/[id]/route.ts` - Single generation CRUD
- Location: `app/api/usage/route.ts` - Credit balance and plan info
- Location: `app/api/stripe/webhook/route.ts` - Stripe event processing
- Location: `app/api/v1/generate/route.ts` - Public API (Studio plan, API key auth)

**Middleware:**
- Location: `middleware.ts`
- Triggers: Every non-static request
- Responsibilities: Auth gating, CSRF, security headers, admin route protection, API v1 passthrough

## Error Handling

**Strategy:** Structured error codes with pre-deduct/refund pattern for credits

**Patterns:**
- API routes return `{ error: string, code: ErrorCode }` via `apiError()` helper from `lib/errors.ts`
- Client-side `getFriendlyError()` maps error codes to user-facing messages
- Credit pre-deduction with refund on failure (prevents overdraw under concurrency)
- Generation failures: partial success supported (batch of 3 can have 2 succeed, 1 fail with per-item refund)
- Circuit breaker (`lib/circuit-breaker.ts`) tracks generation outcomes for service health monitoring
- Kill switch (`lib/killswitch.ts`) can disable generation globally or per-plan via admin panel

## Cross-Cutting Concerns

**Logging:** `console.error` for server-side errors (non-structured). No structured logging framework.

**Validation:** Request validation in `lib/validation.ts` (`validateGenerateRequest`, `validateUpscaleRequest`). Prompt sanitization in `lib/security.ts` (`sanitizePrompt`).

**Authentication:** Auth.js v5 with Google OAuth, JWT strategy. `requireAuth()` helper (`lib/api-auth.ts`) for API routes. Middleware handles page-level auth gating. API v1 uses Bearer token auth with SHA-256 hashed API keys (`lib/api-keys.ts`).

**Rate Limiting:** Redis-backed (Upstash) sliding window rate limiter (`lib/rate-limit-redis.ts`). Tiered by plan (free: 10/min, pro: 30/min, studio: 60/min). Fail-closed: if Redis unavailable, requests are denied.

**CSRF Protection:** Origin/referer validation in `middleware.ts` for POST/PUT/DELETE/PATCH on API routes. API v1 routes exempted (external API calls use Bearer tokens, not cookies).

---

*Architecture analysis: 2026-03-06*
