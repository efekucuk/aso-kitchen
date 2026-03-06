# Coding Conventions

**Analysis Date:** 2026-03-06

## Naming Patterns

**Files:**
- `kebab-case.ts` / `kebab-case.tsx` for all source files
- React components: `kebab-case.tsx` with PascalCase export (e.g., `app-sidebar.tsx` exports `AppSidebar`)
- Custom hooks: `use-*.ts` or `use-*.tsx` prefix (e.g., `use-generation.ts`, `use-history-v2.ts`, `use-usage.tsx`)
- API routes: `route.ts` inside `app/api/[endpoint]/` following Next.js App Router conventions
- DB schema: single file `lib/db/schema.ts`
- Types: centralized in `lib/types.ts`

**Functions:**
- camelCase for all functions and methods: `checkCredits()`, `sanitizePrompt()`, `inferGenerateParams()`
- API route handlers: named exports matching HTTP method (`GET`, `POST`, `PATCH`, `DELETE`)
- Validation functions: `validate*` prefix (e.g., `validateGenerateRequest`, `validateUpscaleRequest`)
- Type guards: `is*` prefix (e.g., `isAuthError`, `isValidUrl`, `isNonEmptyString`, `isValidAppStoreUrl`)
- Check functions: `check*` prefix (e.g., `checkCredits`, `checkRateLimit`)
- React hooks: `use*` prefix (e.g., `useGeneration`, `useWorkspace`, `useUsage`)

**Variables:**
- camelCase for local variables and parameters
- UPPER_SNAKE_CASE for module-level constants: `MAX_BATCH_SIZE`, `VALID_MODES`, `SECURITY_HEADERS`, `TOOL_LABELS`
- Numeric separators for large numbers: `60_000`

**Types:**
- PascalCase for interfaces and type aliases: `CreditCheckResult`, `WorkspaceState`, `GenerateParams`
- Discriminated union pattern for validation results: `{ valid: true } | { valid: false; error: string }`
- Union literal types for constrained values: `type Mode = "remix" | "liveops" | "create"`
- `as const` assertions on constant arrays: `["remix", "liveops", "create"] as const`

**Database:**
- Table names: snake_case plural (`credit_balances`, `generation_results`, `processed_webhook_events`)
- Column names: camelCase in Drizzle schema definition (maps to snake_case in SQL)
- Enum names: camelCase with `Enum` suffix (`planEnum`, `billingIntervalEnum`)
- All tables use `text` UUIDs as primary keys via `crypto.randomUUID()`

## Code Style

**Formatting:**
- No Prettier config detected; relies on editor defaults
- 2-space indentation (observed throughout)
- Semicolons: yes (consistent)
- Trailing commas: yes
- String quotes: double quotes for imports, single quotes in some template literals

**Linting:**
- ESLint 9 with flat config at `eslint.config.mjs`
- Extends `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`
- No custom rules added
- `/* eslint-disable @typescript-eslint/no-explicit-any */` used sparingly in test files for mock typing

**TypeScript:**
- Strict mode enabled (`"strict": true` in `tsconfig.json`)
- Target: ES2017
- Module resolution: bundler
- Path alias: `@/*` maps to project root (`"./*"`)

## Import Organization

**Order:**
1. Node built-ins (rare, only in server code)
2. External packages (`next/server`, `react`, `drizzle-orm`, `stripe`, `lucide-react`)
3. Internal modules via `@/` alias (`@/lib/`, `@/components/`)
4. Relative imports (uncommon, only within same directory)

**Path Aliases:**
- `@/*` is the sole path alias, maps to project root
- Always use `@/lib/...`, `@/components/...`, `@/app/...` for cross-directory imports

**Import Style:**
- Named imports preferred over default imports
- Type-only imports used where appropriate: `import type { NextResponse } from "next/server"`
- Destructured imports for components/utilities: `import { Button } from "@/components/ui/button"`

## Error Handling

**API Routes Pattern:**
Use the centralized error helper from `lib/errors.ts`:

```typescript
import { apiError, ErrorCode } from "@/lib/errors";

// Return structured error responses
return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
return apiError(ErrorCode.VALIDATION_ERROR, validation.error, 400);
return apiError(ErrorCode.INSUFFICIENT_CREDITS, "Not enough credits.", 402);
```

**Error Response Shape:**
```json
{ "error": "Human-readable message", "code": "RATE_LIMITED" }
```

**Error Codes (enum `ErrorCode` in `lib/errors.ts`):**
- `RATE_LIMITED`, `VALIDATION_ERROR`, `MODEL_TIMEOUT`, `MODEL_ERROR`
- `BG_REMOVAL_FAILED`, `APP_NOT_FOUND`, `INTERNAL_ERROR`
- `UNAUTHORIZED`, `INSUFFICIENT_CREDITS`, `FORBIDDEN`

**Client-Side Error Parsing:**
Use `getFriendlyError()` from `lib/errors.ts` to convert API error responses into user-friendly toast messages.

**Non-Critical Operations:**
Use `.catch(() => {})` for fire-and-forget DB updates that should not block the response:
```typescript
await db.update(generations).set({ status: "succeeded" })
  .where(eq(generations.id, generation.id))
  .catch(() => { /* Non-critical: best-effort update */ });
```

**Fail-Closed Pattern:**
Rate limiting and security checks fail closed (deny on error):
```typescript
try {
  const { success, remaining, reset } = await limiter.limit(identifier);
  return { allowed: success, remaining, resetAt: reset };
} catch (error) {
  console.error("Rate limit check failed:", error);
  return { allowed: false, remaining: 0, resetAt: Date.now() + 60_000 };
}
```

**Try-Catch in API Routes:**
Wrap the entire business logic in try-catch, with full credit refund on failure:
```typescript
try {
  // ... business logic ...
} catch (error) {
  await refundCredits(userId, size, undefined, "Generation failed — full refund");
  console.error("Generate error:", error);
  return apiError(ErrorCode.MODEL_ERROR, "Generation failed.", 500);
}
```

## Logging

**Framework:** `console` (no structured logging library)

**Patterns:**
- `console.error()` for caught exceptions and failures: `console.error("Rate limit check failed:", error)`
- No `console.log()` in production code (only `console.error`)
- Error context included as second argument: `console.error("R2 upload failed:", outcome.reason)`

## Comments

**When to Comment:**
- JSDoc `/** ... */` on all exported functions with brief description
- Inline `//` comments for non-obvious logic (SQL behavior, business rules)
- Section dividers in schema: `// --- Enums ---`, `// --- Auth.js tables ---`
- Comments explaining WHY, not WHAT: `// Deduction order: monthly credits first, then bonus credits`
- `// Non-critical` or `// Best effort` on `.catch()` blocks

**JSDoc:**
- Used on all exported utility functions
- Brief single-line format preferred: `/** Validate the body of a POST /api/generate request. */`
- Parameter documentation is omitted (TypeScript types serve that purpose)

## Function Design

**Size:** Functions are focused and typically 20-60 lines. The longest API route handler (`app/api/generate/route.ts`) is ~225 lines but has clear sections separated by comments.

**Parameters:**
- Use interfaces for complex parameter objects (`GenerateParams`, `WorkspaceState`)
- Optional parameters with defaults: `amount: number = 1`
- `unknown` type for unvalidated input, narrowed with runtime checks
- Avoid `any` in production code (only used in test mocks)

**Return Values:**
- Discriminated unions for success/failure: `CreditCheckResult | null`
- `null` for "not found" or "operation failed" cases
- API routes always return `NextResponse.json(...)` or `apiError(...)`
- Boolean returns for simple success/failure: `refundCredits() => Promise<boolean>`

## Module Design

**Exports:**
- Named exports only (no default exports except Next.js pages/layouts and middleware)
- One primary concern per module (e.g., `lib/credits.ts` handles all credit operations)
- Constants co-located with related functions: `MAX_BATCH_SIZE` lives in `lib/validation.ts`

**Barrel Files:**
- Not used. Import directly from specific files: `@/lib/credits`, `@/lib/validation`

**Client vs Server:**
- `"use client"` directive at top of client components and hooks
- No directive = server by default (Next.js App Router convention)
- Server-only modules: `lib/db/`, `lib/credits.ts`, `lib/r2.ts`, `lib/stripe.ts`, `lib/rate-limit-redis.ts`
- Client-side hooks: `lib/use-generation.ts`, `lib/use-history-v2.ts`, `lib/use-usage.tsx`

## State Management

**Pattern:** React Context + useReducer for workspace state

**Implementation:**
- `lib/workspace-context.tsx` defines `WorkspaceState`, `Action` union type, and reducer
- `WorkspaceProvider` wraps the app; `useWorkspace()` hook returns `[state, dispatch]`
- Actions are `{ type: "UPPER_SNAKE_CASE"; payload: T }` discriminated unions
- Separate `UsageProvider` in `lib/use-usage.tsx` for credit/billing data

**Data Fetching:**
- Custom hooks with `fetch()` + `useState` for client-side data
- No external data fetching library (no React Query, SWR, etc.)
- Polling via `setInterval` / `setTimeout` with AbortController for cancellation

## API Route Structure

**Consistent pattern for all API routes:**
```typescript
export async function POST(request: NextRequest) {
  // 1. Auth check
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId, plan } = authResult;

  // 2. Rate limit
  const rl = await checkRateLimit(userId, plan);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }

  // 3. Parse & validate body
  let body: unknown;
  try { body = await request.json(); } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "Invalid JSON body.", 400);
  }
  const validation = validateGenerateRequest(body);
  if (!validation.valid) {
    return apiError(ErrorCode.VALIDATION_ERROR, validation.error, 400);
  }

  // 4. Business logic
  // 5. Return NextResponse.json(...)
}
```

## Component Patterns

**Props:**
- Inline interface definition at usage site: `interface ComposerProps { ... }`
- Destructured in function signature: `export function Composer({ onSend, onCancel, hasResults }: ComposerProps)`

**Component Definition:**
- Named function exports (not arrow functions): `export function Composer(...) { ... }`
- No `React.FC` typing

**UI Library:**
- All base UI components from shadcn/ui in `components/ui/` — do not edit these directly
- Add new shadcn components via `npx shadcn@latest add <component>`
- Use `cn()` from `lib/utils.ts` for conditional class merging

**Icons:**
- Lucide React icons exclusively: `import { Plus, Upload, Link } from "lucide-react"`
- Size convention: `className="h-4 w-4"` (varies by context: `h-3.5 w-3.5` for small, `h-5 w-5` for larger)

**Toasts:**
- Sonner library: `import { toast } from "sonner"`
- Used for user feedback on actions (copy, delete, error notifications)

---

*Convention analysis: 2026-03-06*
