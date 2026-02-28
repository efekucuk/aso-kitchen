import { describe, it, expect, vi, beforeEach } from "vitest";

// Track limit calls to verify behavior
const mockLimit = vi.fn();

// Mock Upstash with proper class constructors
vi.mock("@upstash/redis", () => ({
  Redis: class MockRedis {
    constructor() {
      // Mock constructor
    }
  },
}));

vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class MockRatelimit {
    constructor() {
      // Mock constructor
    }
    async limit(identifier: string) {
      return mockLimit(identifier);
    }
    static slidingWindow() {
      return {};
    }
  },
}));

describe("rate-limit-redis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: allow requests
    mockLimit.mockResolvedValue({
      success: true,
      remaining: 9,
      reset: Date.now() + 60000,
    });
  });

  it("exports checkRateLimit function", async () => {
    const mod = await import("@/lib/rate-limit-redis");
    expect(typeof mod.checkRateLimit).toBe("function");
  });

  it("exports checkPollRateLimit function", async () => {
    const mod = await import("@/lib/rate-limit-redis");
    expect(typeof mod.checkPollRateLimit).toBe("function");
  });

  it("exports checkLookupRateLimit function", async () => {
    const mod = await import("@/lib/rate-limit-redis");
    expect(typeof mod.checkLookupRateLimit).toBe("function");
  });

  it("checkRateLimit returns allowed:true when under limit", async () => {
    mockLimit.mockResolvedValue({
      success: true,
      remaining: 5,
      reset: Date.now() + 30000,
    });

    const { checkRateLimit } = await import("@/lib/rate-limit-redis");
    const result = await checkRateLimit("user-1", "free");

    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(5);
  });

  it("checkRateLimit returns allowed:false when limit exceeded", async () => {
    mockLimit.mockResolvedValue({
      success: false,
      remaining: 0,
      reset: Date.now() + 45000,
    });

    const { checkRateLimit } = await import("@/lib/rate-limit-redis");
    const result = await checkRateLimit("user-1", "free");

    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.resetAt).toBeGreaterThan(Date.now());
  });

  it("checkRateLimit fails closed on Redis error (returns allowed:false)", async () => {
    mockLimit.mockRejectedValue(new Error("Redis connection failed"));

    const { checkRateLimit } = await import("@/lib/rate-limit-redis");
    const result = await checkRateLimit("user-1", "pro");

    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
  });

  it("checkPollRateLimit enforces poll-specific limits", async () => {
    mockLimit.mockResolvedValue({
      success: true,
      remaining: 80,
      reset: Date.now() + 60000,
    });

    const { checkPollRateLimit } = await import("@/lib/rate-limit-redis");
    const result = await checkPollRateLimit("user-1");

    expect(result.allowed).toBe(true);
  });
});
