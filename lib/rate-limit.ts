// Simple in-memory IP-based rate limiter for Vercel serverless functions.
// Note: Each serverless function instance has its own memory, so this
// provides basic per-instance protection rather than global rate limiting.

const rateLimitMap = new Map<
  string,
  { count: number; resetAt: number }
>();

let callsSinceCleanup = 0;
const CLEANUP_INTERVAL = 100;

function cleanup() {
  const now = Date.now();
  rateLimitMap.forEach((entry, key) => {
    if (entry.resetAt <= now) {
      rateLimitMap.delete(key);
    }
  });
}

export function rateLimit(
  ip: string,
  limit: number = 10,
  windowMs: number = 60_000
): { allowed: boolean; remaining: number; resetAt: number } {
  // Periodically clean up expired entries to prevent unbounded growth
  callsSinceCleanup++;
  if (callsSinceCleanup >= CLEANUP_INTERVAL) {
    callsSinceCleanup = 0;
    cleanup();
  }

  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  // No existing entry or window expired — start fresh
  if (!entry || entry.resetAt <= now) {
    const resetAt = now + windowMs;
    rateLimitMap.set(ip, { count: 1, resetAt });
    return { allowed: true, remaining: limit - 1, resetAt };
  }

  // Within current window
  if (entry.count < limit) {
    entry.count++;
    return {
      allowed: true,
      remaining: limit - entry.count,
      resetAt: entry.resetAt,
    };
  }

  // Over limit
  return { allowed: false, remaining: 0, resetAt: entry.resetAt };
}

/** Extract the client IP from a Next.js request object. */
export function getClientIp(request: {
  headers: { get(name: string): string | null };
  ip?: string;
}): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    request.ip ||
    "unknown"
  );
}
