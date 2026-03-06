# Codebase Structure

**Analysis Date:** 2026-03-06

## Directory Layout

```
aso-kitchen/
├── app/                    # Next.js App Router pages and API routes
│   ├── layout.tsx          # Root layout (SessionProvider, fonts, Toaster)
│   ├── page.tsx            # Main page (renders ASOKitchen component)
│   ├── globals.css         # Tailwind v4 + custom CSS
│   ├── manifest.ts         # PWA manifest
│   ├── robots.ts           # Robots.txt config
│   ├── sitemap.ts          # Sitemap config
│   ├── admin/              # Admin panel pages (guarded by middleware)
│   ├── auth/               # Auth pages (signin, error)
│   └── api/                # All API route handlers
├── components/             # React components (app-specific)
│   ├── ui/                 # shadcn/ui primitives (auto-generated)
│   └── screenshots/        # Screenshot editor components (in development)
├── hooks/                  # Shared React hooks
├── lib/                    # Server + client utilities and services
│   └── db/                 # Drizzle ORM schema and client
├── drizzle/                # SQL migration files (generated)
├── public/                 # Static assets (favicons, OG image, logos)
├── scripts/                # Build/maintenance scripts
├── tests/                  # Test files (mirrors app structure)
│   ├── api/                # API route tests
│   └── lib/                # Library module tests
├── middleware.ts            # Auth, CSRF, security headers
├── next.config.ts          # Next.js configuration
├── drizzle.config.ts       # Drizzle ORM configuration
├── vitest.config.ts        # Vitest test configuration
├── vercel.json             # Vercel deployment config
├── docker-compose.yml      # Local Postgres for development
└── CLAUDE.md               # Project documentation for AI assistants
```

## Directory Purposes

**`app/`:**
- Purpose: Next.js App Router file-system routing
- Contains: Pages (`page.tsx`), layouts (`layout.tsx`), API route handlers (`route.ts`)
- Key files: `app/page.tsx` (single main page), `app/layout.tsx` (root layout with providers)

**`app/api/`:**
- Purpose: All server-side API endpoints
- Contains: Route handlers organized by feature domain
- Key subdirectories:
  - `app/api/generate/route.ts` - Icon generation
  - `app/api/generate/cancel/route.ts` - Cancel generation + refund
  - `app/api/upscale/route.ts` - Upscale to higher resolution
  - `app/api/remove-bg/route.ts` - Background removal
  - `app/api/poll/[id]/route.ts` - Poll prediction status
  - `app/api/history/route.ts` - List history (paginated)
  - `app/api/history/[id]/route.ts` - Single generation CRUD
  - `app/api/history/migrate/route.ts` - One-time localStorage migration
  - `app/api/usage/route.ts` - Credit balance + plan info
  - `app/api/stripe/checkout/route.ts` - Create Checkout session
  - `app/api/stripe/portal/route.ts` - Customer Portal session
  - `app/api/stripe/webhook/route.ts` - Stripe webhook handler
  - `app/api/stripe/cancel/route.ts` - Cancel subscription
  - `app/api/stripe/switch-interval/route.ts` - Switch billing interval
  - `app/api/keys/route.ts` - API key CRUD (Studio plan)
  - `app/api/v1/generate/route.ts` - Public API endpoint
  - `app/api/lookup/route.ts` - iTunes app lookup
  - `app/api/download/route.ts` - Image download proxy
  - `app/api/proxy-image/route.ts` - CORS proxy for Apple CDN images
  - `app/api/pending/route.ts` - Resume in-progress generations
  - `app/api/account/delete/route.ts` - Account deletion
  - `app/api/admin/` - Admin endpoints (stats, users, killswitch, audit)

**`app/admin/`:**
- Purpose: Admin dashboard pages
- Contains: User management, system stats, kill switch controls
- Key files: `app/admin/page.tsx`, `app/admin/users/page.tsx`, `app/admin/users/[id]/page.tsx`, `app/admin/system/page.tsx`

**`app/auth/`:**
- Purpose: Authentication UI pages
- Contains: Sign-in page, error page
- Key files: `app/auth/signin/page.tsx`, `app/auth/error/page.tsx`

**`components/`:**
- Purpose: All React components for the application
- Contains: Feature components (workspace, composer, sidebar, results, dialogs)
- Key files:
  - `components/aso-kitchen.tsx` - Root orchestrator (wires state, hooks, UI)
  - `components/workspace.tsx` - Main content area (welcome screen OR generation tree + composer)
  - `components/composer.tsx` - Bottom-pinned input bar (text input, attach, send/stop, chips)
  - `components/welcome-screen.tsx` - Empty state with quick-start cards
  - `components/app-sidebar.tsx` - History sidebar with sessions
  - `components/generation-tree.tsx` - Tree visualization of generation history
  - `components/result-card.tsx` - Individual result image card
  - `components/result-grid.tsx` - Grid of result cards
  - `components/settings-popover.tsx` - Generation settings (batch size, style)
  - `components/settings-dialog.tsx` - Full settings modal (API keys tab for Studio)
  - `components/usage-dialog.tsx` - Credit usage and billing dialog
  - `components/user-menu.tsx` - User avatar dropdown
  - `components/tool-nav.tsx` - Sidebar tool navigation (Icons, Screenshots, Description)
  - `components/preview-mockup.tsx` - App Store / Home Screen preview
  - `components/compare-strip.tsx` - Side-by-side comparison strip
  - `components/brand-colors.tsx` - Brand color picker
  - `components/reference-images.tsx` - Reference image attachment
  - `components/tree-node-card.tsx` - Single node in generation tree
  - `components/tree-source-card.tsx` - Source image card in tree
  - `components/tree-connector.tsx` - Visual connector lines between tree nodes
  - `components/branch-tabs.tsx` - Tab navigation for tree branches

**`components/ui/`:**
- Purpose: shadcn/ui design system primitives
- Contains: Auto-generated components (do NOT edit manually)
- Key files: `button.tsx`, `dialog.tsx`, `sidebar.tsx`, `popover.tsx`, `select.tsx`, `tabs.tsx`, `textarea.tsx`, `tooltip.tsx`, `sheet.tsx`, `scroll-area.tsx`, `dropdown-menu.tsx`, `context-menu.tsx`, `alert-dialog.tsx`, `card.tsx`, `badge.tsx`, `avatar.tsx`, `table.tsx`, `chart.tsx`, `sonner.tsx`

**`components/screenshots/`:**
- Purpose: Screenshot editor feature (in active development)
- Contains: Canvas-based screenshot editor with AI generation
- Status: Phases 1-3 complete, AI-first direction pivot in progress

**`hooks/`:**
- Purpose: Shared React hooks
- Contains: `use-mobile.ts` (responsive breakpoint detection)

**`lib/`:**
- Purpose: Server and client utility modules
- Contains: All business logic, service integrations, types, state management
- Key files:
  - `lib/auth.ts` - Auth.js v5 config (Google OAuth, JWT, DrizzleAdapter)
  - `lib/auth-types.ts` - NextAuth type augmentations
  - `lib/api-auth.ts` - `requireAuth()` helper for API routes
  - `lib/credits.ts` - Credit system (check, deduct, refund, reset cycle)
  - `lib/rate-limit-redis.ts` - Upstash Redis rate limiter (tiered by plan)
  - `lib/r2.ts` - Cloudflare R2 client (upload, delete, presigned URLs)
  - `lib/stripe.ts` - Stripe client (checkout, portal, customer management)
  - `lib/replicate.ts` - Replicate API helpers (create prediction)
  - `lib/api-keys.ts` - API key generation, validation, revocation
  - `lib/security.ts` - CSRF validation, prompt sanitization
  - `lib/validation.ts` - Request validation (generate, upscale, App Store URLs)
  - `lib/errors.ts` - Error codes, `apiError()` helper, friendly error messages
  - `lib/circuit-breaker.ts` - Generation health monitoring
  - `lib/killswitch.ts` - Service kill switch (disable generation)
  - `lib/cost-config.ts` - Credit cost configuration
  - `lib/prompts.ts` - All AI prompt templates
  - `lib/infer-mode.ts` - Mode inference (create/remix/liveops/refinement)
  - `lib/types.ts` - All TypeScript types (Mode, Theme, TreeNode, GenerateParams, etc.)
  - `lib/workspace-context.tsx` - WorkspaceProvider (React Context + useReducer)
  - `lib/use-generation.ts` - Generation hook (generate, poll, cancel, upscale, retry)
  - `lib/use-history-v2.ts` - Server-synced history hook (API + localStorage cache)
  - `lib/use-usage.tsx` - UsageProvider + hook for credit balance
  - `lib/storage.ts` - History label generation, thumbnail creation
  - `lib/export.ts` - ZIP download, icon pack export (iOS/Android sizes)
  - `lib/tree-utils.ts` - Tree node utilities (convert tree to snapshots, find leaves)
  - `lib/ref-image-cache.ts` - Reference image caching
  - `lib/alert.ts` - Alert utilities
  - `lib/admin.ts` - Admin helper functions
  - `lib/admin-audit.ts` - Admin audit logging
  - `lib/utils.ts` - General utilities (cn class merge helper)

**`lib/db/`:**
- Purpose: Database schema and client
- Contains: Drizzle ORM table definitions, singleton client
- Key files:
  - `lib/db/index.ts` - Drizzle client singleton (pg Pool)
  - `lib/db/schema.ts` - All DB tables (users, accounts, sessions, subscriptions, credit_balances, credit_transactions, generations, generation_results, user_settings, api_keys, processed_webhook_events, admin_audit_log)

**`drizzle/`:**
- Purpose: SQL migration files
- Contains: Generated migration SQL files and snapshot metadata
- Generated: Yes (via `npm run db:generate`)
- Committed: Yes

**`tests/`:**
- Purpose: Test files
- Contains: API route tests and library module tests
- Key files:
  - `tests/setup.ts` - Test setup file
  - `tests/api/generate.test.ts` - Generation API tests
  - `tests/api/stripe-webhook.test.ts` - Stripe webhook tests
  - `tests/lib/credits.test.ts` - Credit system tests
  - `tests/lib/rate-limit-redis.test.ts` - Rate limiter tests
  - `tests/lib/security.test.ts` - Security utility tests
  - `tests/lib/stripe.test.ts` - Stripe integration tests
  - `tests/lib/validation.test.ts` - Validation tests

**`scripts/`:**
- Purpose: Build and maintenance scripts
- Contains: DB safety guard, DB cleanup, favicon generation
- Key files:
  - `scripts/db-guard.mjs` - Blocks db:push/db:migrate against production hosts
  - `scripts/db-cleanup.mjs` - Database cleanup utility
  - `scripts/generate-favicons.mjs` - Favicon generation script

**`public/`:**
- Purpose: Static assets served at root
- Contains: Favicons, logos, OG image, PWA icons, `llms.txt`
- Generated: No
- Committed: Yes

## Key File Locations

**Entry Points:**
- `app/page.tsx`: Main application page (renders `<ASOKitchen />`)
- `app/layout.tsx`: Root layout (SessionProvider, TooltipProvider, fonts, Toaster)
- `middleware.ts`: Request-level auth, CSRF, security headers

**Configuration:**
- `next.config.ts`: Next.js config
- `drizzle.config.ts`: Drizzle ORM config (schema path, DB connection)
- `vitest.config.ts`: Test config
- `vercel.json`: Deployment config (maxDuration: 60)
- `components.json`: shadcn/ui component config
- `tsconfig.json`: TypeScript config (path alias `@/` -> project root)
- `eslint.config.mjs`: ESLint config
- `postcss.config.mjs`: PostCSS config (Tailwind v4)
- `docker-compose.yml`: Local Postgres for development

**Core Logic:**
- `components/aso-kitchen.tsx`: Root orchestrator (all handler wiring)
- `lib/workspace-context.tsx`: Client state management
- `lib/use-generation.ts`: Generation lifecycle hook
- `lib/infer-mode.ts`: Mode inference logic
- `app/api/generate/route.ts`: Server-side generation pipeline

**Testing:**
- `tests/setup.ts`: Test setup
- `tests/api/`: API route tests
- `tests/lib/`: Library module tests

## Naming Conventions

**Files:**
- Components: `kebab-case.tsx` (e.g., `result-card.tsx`, `app-sidebar.tsx`)
- Hooks: `use-kebab-case.ts` or `use-kebab-case.tsx` (e.g., `use-generation.ts`, `use-usage.tsx`)
- Library modules: `kebab-case.ts` (e.g., `rate-limit-redis.ts`, `api-auth.ts`)
- API routes: `route.ts` inside feature-named directory (e.g., `app/api/generate/route.ts`)
- Tests: `kebab-case.test.ts` in `tests/` mirroring source structure
- UI primitives: `kebab-case.tsx` in `components/ui/` (shadcn convention)

**Directories:**
- Feature directories: `kebab-case` (e.g., `app/api/stripe/`, `components/screenshots/`)
- Dynamic routes: `[param]` (e.g., `app/api/poll/[id]/`, `app/admin/users/[id]/`)
- Catch-all routes: `[...param]` (e.g., `app/api/auth/[...nextauth]/`)

**Exports:**
- Components: Named exports, PascalCase (e.g., `export function Workspace()`)
- Hooks: Named exports, camelCase with `use` prefix (e.g., `export function useGeneration()`)
- Utilities: Named exports, camelCase (e.g., `export async function requireAuth()`)
- Types: Named exports, PascalCase (e.g., `export type GenerateParams`)
- No barrel files (`index.ts`) except `lib/db/index.ts` for the DB client

## Where to Add New Code

**New API Endpoint:**
- Create: `app/api/{feature}/route.ts`
- Use `requireAuth()` from `lib/api-auth.ts` for auth
- Use `checkRateLimit()` from `lib/rate-limit-redis.ts` for rate limiting
- Use `apiError()` from `lib/errors.ts` for error responses
- Use `validateX()` pattern from `lib/validation.ts` for input validation
- Add tests in `tests/api/{feature}.test.ts`

**New UI Component:**
- Create: `components/{component-name}.tsx`
- Use shadcn/ui primitives from `components/ui/`
- Access state via `useWorkspace()` from `lib/workspace-context.tsx`
- For new shadcn components: `npx shadcn@latest add <component>`

**New Service Module:**
- Create: `lib/{service-name}.ts`
- Follow existing patterns: named exports, async functions, typed parameters
- If it needs DB access: import `db` from `lib/db` and tables from `lib/db/schema`

**New Hook:**
- Client hooks: `lib/use-{name}.ts` (convention for app-specific hooks in `lib/`)
- Generic hooks: `hooks/use-{name}.ts` (convention for reusable hooks)

**New Database Table:**
- Add table definition in `lib/db/schema.ts`
- Export the table and its inferred type
- Run `npm run db:generate` to create migration SQL
- Run `npm run db:push` (with `ALLOW_DB_PUSH=true` for production)

**New ASO Tool (Screenshots, Description):**
- Components: `components/{tool}/` directory
- API routes: `app/api/{tool}/route.ts`
- Add tool to `WorkspaceState.activeTool` union type in `lib/workspace-context.tsx`
- Tool switching is handled by `components/tool-nav.tsx`

**New Admin Feature:**
- Pages: `app/admin/{feature}/page.tsx`
- API: `app/api/admin/{feature}/route.ts`
- Admin access is automatically enforced by middleware for `/admin` and `/api/admin` paths

## Special Directories

**`components/ui/`:**
- Purpose: shadcn/ui auto-generated components
- Generated: Yes (via `npx shadcn@latest add`)
- Committed: Yes
- Rule: Do NOT edit manually. Use shadcn CLI to add/update.

**`drizzle/`:**
- Purpose: SQL migration files and snapshots
- Generated: Yes (via `npm run db:generate`)
- Committed: Yes

**`.planning/`:**
- Purpose: GSD planning documents (codebase analysis, phase plans)
- Generated: Yes (by AI tools)
- Committed: Yes

**`.github/`:**
- Purpose: GitHub configuration (CI, Dependabot, CODEOWNERS)
- Key files: `.github/workflows/ci.yml`

---

*Structure analysis: 2026-03-06*
