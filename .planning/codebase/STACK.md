# Technology Stack

**Analysis Date:** 2026-03-06

## Languages

**Primary:**
- TypeScript ~5.x - All application code (frontend + backend)

**Secondary:**
- JavaScript (ESM) - Build scripts in `scripts/` directory (`db-guard.mjs`, `db-cleanup.mjs`, `generate-favicons.mjs`)
- CSS - Tailwind v4 with OKLch color space, dark-mode-only (`app/globals.css`)

## Runtime

**Environment:**
- Node.js 20 (pinned in CI via `actions/setup-node`)
- Vercel serverless functions (60s max duration via `vercel.json`)

**Package Manager:**
- npm
- Lockfile: `package-lock.json` (present, CI uses `npm ci`)

## Frameworks

**Core:**
- Next.js 16.1.6 - App Router, React Server Components (`next.config.ts`)
- React 19.2.3 - UI rendering
- React DOM 19.2.3

**Testing:**
- Vitest 4.x - Test runner (`vitest.config.ts`)
- @testing-library/react 16.x - Component testing
- jsdom 28.x - Browser environment simulation
- @vitejs/plugin-react 5.x - JSX transform for tests

**Build/Dev:**
- TypeScript ~5.x - Type checking (`tsconfig.json`, target ES2017, strict mode)
- ESLint 9.x - Linting with flat config (`eslint.config.mjs`)
- eslint-config-next 16.1.6 - Next.js-specific lint rules (core-web-vitals + typescript)
- PostCSS with `@tailwindcss/postcss` plugin (`postcss.config.mjs`)
- sharp 0.34.x - Image optimization (dev dependency for Next.js image processing)
- Drizzle Kit 0.31.x - DB migration generation and studio

## Key Dependencies

**Critical:**
- `next-auth` ^5.0.0-beta.30 - Authentication (Auth.js v5, JWT strategy, Google OAuth)
- `drizzle-orm` ^0.45.1 - Database ORM (PostgreSQL, parameterized queries)
- `pg` ^8.19.0 - PostgreSQL client (connection pool, max 3 connections)
- `stripe` ^20.4.0 - Payment processing (Checkout, Portal, Webhooks)
- `@aws-sdk/client-s3` ^3.1000.0 - Cloudflare R2 storage (S3-compatible)
- `@aws-sdk/s3-request-presigner` ^3.1000.0 - Presigned URL generation for R2

**Infrastructure:**
- `@upstash/ratelimit` ^2.0.8 - Redis-backed rate limiting (sliding window)
- `@upstash/redis` ^1.36.3 - Redis client for rate limiting + circuit breaker
- `@auth/drizzle-adapter` ^1.11.1 - Auth.js database adapter for Drizzle

**UI:**
- `radix-ui` ^1.4.3 - Headless UI primitives (via shadcn/ui)
- `tailwindcss` ^4 - Utility-first CSS
- `tailwind-merge` ^3.5.0 - Conditional class merging
- `class-variance-authority` ^0.7.1 - Component variant management
- `clsx` ^2.1.1 - Conditional className strings
- `lucide-react` ^0.575.0 - Icon library
- `motion` ^12.34.3 - Animations (Framer Motion, imported as `motion/react`)
- `sonner` ^2.0.7 - Toast notifications
- `recharts` ^2.15.4 - Charts (admin dashboard)
- `next-themes` ^0.4.6 - Theme management (dark mode only)
- `geist` ^1.7.0 - Geist Sans + Geist Mono fonts

**Utilities:**
- `jszip` ^3.10.1 - ZIP file generation (screenshot batch export)
- `shadcn` ^3.8.5 (dev) - Component scaffolding CLI
- `tw-animate-css` ^1.4.0 (dev) - Tailwind animation utilities

## Configuration

**TypeScript (`tsconfig.json`):**
- Target: ES2017
- Module: ESNext with bundler resolution
- Strict mode enabled
- Path alias: `@/*` maps to project root
- JSX: react-jsx

**ESLint (`eslint.config.mjs`):**
- Flat config format (ESLint 9)
- Extends: `eslint-config-next/core-web-vitals` + `eslint-config-next/typescript`

**PostCSS (`postcss.config.mjs`):**
- Single plugin: `@tailwindcss/postcss` (Tailwind v4 integration)

**Vitest (`vitest.config.ts`):**
- Environment: jsdom
- Setup file: `tests/setup.ts`
- Test pattern: `tests/**/*.test.{ts,tsx}`
- Path alias: `@/` resolved to project root

**Drizzle (`drizzle.config.ts`):**
- Dialect: PostgreSQL
- Schema: `lib/db/schema.ts`
- Migrations output: `drizzle/`

**Vercel (`vercel.json`):**
- API route max duration: 60 seconds

**Next.js (`next.config.ts`):**
- Security headers on all routes (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy)
- Remote image patterns: `is1-ssl.mzstatic.com` (Apple CDN), `replicate.delivery`, `pbxt.replicate.delivery`, `*.r2.dev`, `*.r2.cloudflarestorage.com`

**Environment:**
- `.env` - Local development (exists, never read by CI)
- `.env.preview` - Preview deployment config
- `.env.production` - Production deployment config
- All sensitive values via environment variables (see INTEGRATIONS.md)

## Scripts

**Application:**
- `npm run dev` - Start Next.js dev server
- `npm run build` - Production build
- `npm run start` - Start production server
- `npm run lint` - Run ESLint

**Database:**
- `npm run db:generate` - Generate Drizzle migrations (safe, local files only)
- `npm run db:migrate` - Run migrations (guarded by `scripts/db-guard.mjs`)
- `npm run db:push` - Push schema to DB (guarded by `scripts/db-guard.mjs`)
- `npm run db:studio` - Open Drizzle Studio (read-only)
- `npm run dev:db` - Start local Postgres via Docker Compose
- `npm run dev:db:stop` - Stop local Postgres
- `npm run dev:db:reset` - Reset local Postgres (destroy data + restart)

**Testing:**
- `npm run test` - Run tests in watch mode
- `npm run test:run` - Single test run
- `npm run test:coverage` - Tests with coverage report

**Dev Tools:**
- `npm run dev:stripe` - Forward Stripe webhooks to localhost
- `npx shadcn@latest add <component>` - Add new shadcn/ui component

**Utility Scripts:**
- `scripts/db-guard.mjs` - Blocks `db:push`/`db:migrate` against production hosts
- `scripts/db-cleanup.mjs` - Database cleanup utility
- `scripts/generate-favicons.mjs` - Favicon generation

## Platform Requirements

**Development:**
- Node.js 20+
- Docker (optional, for local Postgres via `docker-compose.yml`)
- Stripe CLI (optional, for webhook forwarding)

**Production:**
- Vercel (deployment platform)
- Railway PostgreSQL (database)
- Upstash Redis (rate limiting + circuit breaker)
- Cloudflare R2 (image storage)

---

*Stack analysis: 2026-03-06*
