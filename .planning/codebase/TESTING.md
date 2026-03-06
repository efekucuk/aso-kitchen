# Testing Patterns

**Analysis Date:** 2026-03-06

## Test Framework

**Runner:**
- Vitest 4.x
- Config: `vitest.config.ts`
- Environment: jsdom (via `jsdom` package)
- React plugin: `@vitejs/plugin-react`

**Assertion Library:**
- Vitest built-in `expect` (Chai-compatible API)
- No additional assertion libraries

**Run Commands:**
```bash
npm run test              # Watch mode (vitest)
npm run test:run          # Single run (vitest run)
npm run test:coverage     # Coverage report (vitest run --coverage)
```

## Test File Organization

**Location:**
- Separate `tests/` directory at project root (NOT co-located with source)
- Mirrors source structure: `tests/lib/` for `lib/` modules, `tests/api/` for API routes

**Naming:**
- `*.test.ts` for pure logic tests
- No `*.test.tsx` component tests exist currently

**Structure:**
```
tests/
├── setup.ts                        # Global test setup (mocks, env vars)
├── lib/
│   ├── credits.test.ts             # Credit system (check, deduct, refund, initialize)
│   ├── validation.test.ts          # Request validation functions
│   ├── security.test.ts            # Prompt sanitization, security headers
│   ├── rate-limit-redis.test.ts    # Rate limiter behavior
│   └── stripe.test.ts             # Stripe utility functions (priceIdToPlan, planToCredits)
└── api/
    ├── generate.test.ts            # Generate API validation (reuses validation lib)
    └── stripe-webhook.test.ts      # Stripe webhook handler (full route test)
```

## Test Setup

**Global setup file:** `tests/setup.ts`

```typescript
import { vi } from "vitest";

// Mock next-auth (required by many modules)
vi.mock("next-auth", () => ({
  default: vi.fn(),
}));

// Mock environment variables with test values
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
process.env.NEXTAUTH_URL = "http://localhost:3000";
process.env.NEXTAUTH_SECRET = "test-secret-at-least-32-chars-long!";
process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
process.env.UPSTASH_REDIS_REST_URL = "https://test.upstash.io";
process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
process.env.REPLICATE_API_TOKEN = "r8_test";
process.env.STRIPE_SECRET_KEY = "sk_test_123";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_123";
```

**Path Aliases:**
Vitest config mirrors the `@/*` alias from `tsconfig.json`:
```typescript
resolve: {
  alias: {
    "@": path.resolve(__dirname, "."),
  },
},
```

## Test Structure

**Suite Organization:**
```typescript
import { describe, it, expect, vi, beforeEach } from "vitest";

describe("feature or module name", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("sub-feature or function name", () => {
    it("describes expected behavior in plain English", () => {
      // Arrange
      mockFindFirst.mockResolvedValue({ ... });

      // Act
      const result = await functionUnderTest(args);

      // Assert
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(7);
    });
  });
});
```

**Patterns:**
- Nested `describe` blocks: outer = module, inner = function/method
- `beforeEach` with `vi.clearAllMocks()` at the top of each `describe`
- Test names start with action verbs: "rejects", "accepts", "returns", "includes", "maps"
- Edge cases tested explicitly: empty input, boundary values, error conditions

## Mocking

**Framework:** Vitest built-in `vi.mock()` and `vi.fn()`

**Database Mocking Pattern (most common):**
Use `vi.hoisted()` to declare mock functions, then reference them in `vi.mock()` factories:

```typescript
const { mockFindFirst, mockReturning, mockUpdate, mockInsert } = vi.hoisted(() => {
  const mockFindFirst = vi.fn();
  const mockReturning = vi.fn();
  const mockWhere = vi.fn((): any => ({ returning: mockReturning }));
  const mockSet = vi.fn((): any => ({ where: mockWhere }));
  const mockUpdate = vi.fn((): any => ({ set: mockSet }));
  const mockValues = vi.fn((): any => ({ onConflictDoNothing: vi.fn() }));
  const mockInsert = vi.fn((): any => ({ values: mockValues }));
  return { mockFindFirst, mockReturning, mockUpdate, mockInsert, /* ... */ };
});

vi.mock("@/lib/db", () => ({
  db: {
    query: {
      creditBalances: { findFirst: mockFindFirst },
    },
    update: mockUpdate,
    insert: mockInsert,
  },
}));
```

**External Service Mocking (Stripe, Redis):**
Mock the entire module with class constructors:

```typescript
vi.mock("stripe", () => ({
  default: class MockStripe {
    constructor() {}
    customers = { create: vi.fn() };
    checkout = { sessions: { create: vi.fn() } };
    webhooks = { constructEvent: vi.fn() };
  },
}));

vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class MockRatelimit {
    constructor() {}
    async limit(identifier: string) {
      return mockLimit(identifier);
    }
    static slidingWindow() { return {}; }
  },
}));
```

**API Route Testing Pattern:**
Import the route handler directly and call it with constructed `Request` objects:

```typescript
import { POST } from "@/app/api/stripe/webhook/route";

function makeRequest(body: string, signature: string | null): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (signature) headers.set("stripe-signature", signature);
  return new Request("http://localhost:3000/api/stripe/webhook", {
    method: "POST",
    headers,
    body,
  });
}

it("returns 400 when stripe-signature header is missing", async () => {
  const req = makeRequest("{}", null);
  const res = await POST(req as never);
  expect(res.status).toBe(400);
  const data = await res.json();
  expect(data.error).toContain("signature");
});
```

**What to Mock:**
- Database (`@/lib/db`) -- always mock, no test database
- External SDKs (Stripe, Upstash Redis, Replicate) -- always mock
- Auth (`@/lib/auth`) -- mock for API route tests
- R2/S3 (`@/lib/r2`) -- mock for API route tests
- `next-auth` -- globally mocked in `tests/setup.ts`

**What NOT to Mock:**
- Pure logic functions (`validateGenerateRequest`, `sanitizePrompt`, `isValidAppStoreUrl`)
- Type utilities and constants
- The function under test itself

## Fixtures and Factories

**Test Data:**
Inline data objects constructed per-test (no shared fixture files or factory functions):

```typescript
mockFindFirst.mockResolvedValue({
  monthlyCredits: 10,
  monthlyUsed: 3,
  bonusCredits: 0,
  cycleResetAt: new Date(Date.now() + 86400000),
});
```

**Location:**
- No dedicated fixtures directory
- Test data is defined inline within each `it()` block or in `beforeEach`

**Helper Functions:**
- `makeRequest()` factory in `tests/api/stripe-webhook.test.ts` for constructing Request objects
- No shared test utilities file

## Coverage

**Requirements:** No enforced coverage thresholds

**View Coverage:**
```bash
npm run test:coverage
```

**Current coverage focus:**
- Credit system logic (check, deduct, refund, initialize)
- Input validation (generate, upscale, App Store URL)
- Security utilities (prompt sanitization, headers)
- Rate limiting behavior (allow, deny, fail-closed)
- Stripe utilities (price-to-plan mapping, credit amounts)
- Stripe webhook handler (signature verification, event processing, idempotency)

## Test Types

**Unit Tests:**
- Pure function testing for `lib/validation.ts`, `lib/security.ts`, `lib/credits.ts`
- Mock all external dependencies
- Focus on input/output and edge cases

**Integration Tests:**
- API route handler tests (`tests/api/`) that exercise the full handler with mocked backends
- Test HTTP status codes, response shapes, and side effects (DB calls)
- Example: `stripe-webhook.test.ts` tests the complete webhook flow including idempotency checks

**E2E Tests:**
- Not used. No Playwright, Cypress, or similar framework configured.

**Component Tests:**
- `@testing-library/react` is installed but no component tests exist currently
- jsdom environment is configured and ready

## Common Patterns

**Async Testing:**
```typescript
it("returns allowed:true when user has sufficient credits", async () => {
  mockFindFirst.mockResolvedValue({
    monthlyCredits: 10,
    monthlyUsed: 3,
    bonusCredits: 0,
    cycleResetAt: new Date(Date.now() + 86400000),
  });

  const result = await checkCredits("user-1", 1);

  expect(result.allowed).toBe(true);
  expect(result.remaining).toBe(7);
});
```

**Error Testing:**
```typescript
it("returns 400 when signature verification fails", async () => {
  mockConstructEvent.mockImplementation(() => {
    throw new Error("Invalid signature");
  });

  const req = makeRequest("{}", "sig_invalid");
  const res = await POST(req as never);
  expect(res.status).toBe(400);
  const data = await res.json();
  expect(data.error).toContain("Invalid signature");
});
```

**Fail-Closed Testing:**
```typescript
it("fails closed on Redis error (returns allowed:false)", async () => {
  mockLimit.mockRejectedValue(new Error("Redis connection failed"));

  const { checkRateLimit } = await import("@/lib/rate-limit-redis");
  const result = await checkRateLimit("user-1", "pro");

  expect(result.allowed).toBe(false);
  expect(result.remaining).toBe(0);
});
```

**Dynamic Import Pattern:**
Some tests use dynamic `await import()` to test modules that initialize singletons:
```typescript
it("exports checkRateLimit function", async () => {
  const mod = await import("@/lib/rate-limit-redis");
  expect(typeof mod.checkRateLimit).toBe("function");
});
```

**Negative Assertion Pattern:**
Verify that side effects did NOT happen on failure paths:
```typescript
it("returns null when insufficient credits", async () => {
  mockReturning.mockResolvedValue([]);
  const result = await deductCredits("user-1", 5);
  expect(result).toBeNull();
  expect(mockInsert).not.toHaveBeenCalled(); // No transaction recorded
});
```

**Idempotency Testing:**
```typescript
it("returns 200 with duplicate flag when event was already processed", async () => {
  mockWebhookFindFirst.mockResolvedValueOnce({
    id: "existing-id",
    stripeEventId: "evt_already_processed",
  });

  const res = await POST(req as never);
  expect(res.status).toBe(200);
  const data = await res.json();
  expect(data.duplicate).toBe(true);
  expect(mockDbUpdate).not.toHaveBeenCalled();
});
```

## Test Gaps

**Not Tested:**
- React components (no component tests despite `@testing-library/react` being installed)
- Client-side hooks (`use-generation.ts`, `use-history-v2.ts`, `use-usage.tsx`)
- Mode inference logic (`lib/infer-mode.ts`)
- Prompt building (`lib/prompts.ts`)
- R2 upload/delete operations (`lib/r2.ts`)
- API key generation and validation (`lib/api-keys.ts`)
- Middleware (`middleware.ts`)
- Circuit breaker / killswitch logic

---

*Testing analysis: 2026-03-06*
