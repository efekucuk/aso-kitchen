import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

// Rate limit tiers by plan
const limiters = {
  free: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(10, "60 s"),
    prefix: "rl:free",
    analytics: false,
  }),
  pro: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(30, "60 s"),
    prefix: "rl:pro",
    analytics: false,
  }),
  studio: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(60, "60 s"),
    prefix: "rl:studio",
    analytics: false,
  }),
  poll: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(100, "60 s"),
    prefix: "rl:poll",
    analytics: false,
  }),
  lookup: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(20, "60 s"),
    prefix: "rl:lookup",
    analytics: false,
  }),
  general: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(60, "60 s"),
    prefix: "rl:general",
    analytics: false,
  }),
  auth: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(20, "60 s"),
    prefix: "rl:auth",
    analytics: false,
  }),
};

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

/**
 * Check rate limit for a user based on their plan.
 */
export async function checkRateLimit(
  identifier: string,
  plan: string = "free"
): Promise<RateLimitResult> {
  const limiter = limiters[plan as keyof typeof limiters] || limiters.free;

  try {
    const { success, remaining, reset } = await limiter.limit(identifier);
    return {
      allowed: success,
      remaining,
      resetAt: reset,
    };
  } catch (error) {
    // If Redis is unavailable, deny the request (fail closed for security)
    console.error("Rate limit check failed:", error);
    return { allowed: false, remaining: 0, resetAt: Date.now() + 60_000 };
  }
}

/**
 * Check rate limit for polling endpoints (higher limit).
 */
export async function checkPollRateLimit(
  identifier: string
): Promise<RateLimitResult> {
  try {
    const { success, remaining, reset } = await limiters.poll.limit(identifier);
    return { allowed: success, remaining, resetAt: reset };
  } catch (error) {
    console.error("Poll rate limit check failed:", error);
    return { allowed: false, remaining: 0, resetAt: Date.now() + 60_000 };
  }
}

/**
 * Check rate limit for lookup endpoints.
 */
export async function checkLookupRateLimit(
  identifier: string
): Promise<RateLimitResult> {
  try {
    const { success, remaining, reset } = await limiters.lookup.limit(identifier);
    return { allowed: success, remaining, resetAt: reset };
  } catch (error) {
    console.error("Lookup rate limit check failed:", error);
    return { allowed: false, remaining: 0, resetAt: Date.now() + 60_000 };
  }
}

/**
 * Check rate limit for auth endpoints (20 req/min per IP, stricter to slow brute-force).
 */
export async function checkAuthRateLimit(
  identifier: string
): Promise<RateLimitResult> {
  try {
    const { success, remaining, reset } = await limiters.auth.limit(identifier);
    return { allowed: success, remaining, resetAt: reset };
  } catch (error) {
    console.error("Auth rate limit check failed:", error);
    return { allowed: false, remaining: 0, resetAt: Date.now() + 60_000 };
  }
}

/**
 * Check general rate limit for unprotected endpoints (60 req/min per user).
 */
export async function checkGeneralRateLimit(
  identifier: string
): Promise<RateLimitResult> {
  try {
    const { success, remaining, reset } = await limiters.general.limit(identifier);
    return { allowed: success, remaining, resetAt: reset };
  } catch (error) {
    console.error("General rate limit check failed:", error);
    return { allowed: false, remaining: 0, resetAt: Date.now() + 60_000 };
  }
}
