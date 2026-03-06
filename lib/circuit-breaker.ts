import { Redis } from "@upstash/redis";
import { logAdminAction } from "@/lib/admin-audit";
import { sendAlert } from "@/lib/alert";
import type { PredictionResult } from "@/lib/replicate";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

// --- Constants ---
const FAILURE_THRESHOLD = 5;
const COOLDOWN_SECONDS = 600; // 10 minutes
const FAILURE_TTL_SECONDS = 1800; // 30 min sliding window for counter
const WAS_TRIPPED_TTL_SECONDS = 3600; // 1 hour for recovery notification flag

const KEY_FAILURES = "cb:consecutive_failures";
const KEY_TRIP_META = "cb:trip_metadata";
const KEY_WAS_TRIPPED = "cb:was_tripped";
const KEY_KILLSWITCH = "killswitch:global_generation_disabled";

// System user for audit log
const SYSTEM_USER_ID = "system";
const SYSTEM_EMAIL = "system/circuit-breaker";

// --- Public API ---

/**
 * Record the outcome of a generation batch.
 * Called after Promise.all(predictions) returns.
 * Fire-and-forget — callers should `.catch(() => {})`.
 */
export async function recordGenerationOutcome(
  results: PredictionResult[]
): Promise<void> {
  try {
    // Only consider terminal statuses; ignore still-processing predictions
    const terminal = results.filter(
      (r) => r.status === "succeeded" || r.status === "failed"
    );

    if (terminal.length === 0) return; // All still processing, nothing to record

    const anySucceeded = terminal.some((r) => r.status === "succeeded");

    if (anySucceeded) {
      await handleSuccess();
    } else {
      // Only count as infrastructure failure if it's NOT a content filter rejection.
      // "Failed to generate image" = Gemini content/safety filter (user's prompt was blocked).
      // These are expected for copyrighted characters, NSFW, etc. — not an outage.
      const isContentRejection = terminal.every(
        (r) => r.error === "Failed to generate image." || r.error === "Failed to generate image"
      );
      if (!isContentRejection) {
        await handleFailure();
      }
    }
  } catch (err) {
    // Fail-open: circuit breaker errors never block generation
    console.error("[CircuitBreaker] recordGenerationOutcome error:", err);
  }
}

/**
 * Record a generation-level error (network error, timeout, Replicate exception).
 * Called from catch block in generate route.
 * Fire-and-forget — callers should `.catch(() => {})`.
 */
export async function recordGenerationError(): Promise<void> {
  try {
    await handleFailure();
  } catch (err) {
    console.error("[CircuitBreaker] recordGenerationError error:", err);
  }
}

/**
 * Get current circuit breaker status for admin UI.
 */
export async function getCircuitBreakerStatus(): Promise<{
  consecutiveFailures: number;
  isTripped: boolean;
  tripMetadata: TripMetadata | null;
  threshold: number;
  cooldownSeconds: number;
}> {
  try {
    const pipeline = redis.pipeline();
    pipeline.get(KEY_FAILURES);
    pipeline.get(KEY_TRIP_META);
    pipeline.get(KEY_KILLSWITCH);

    const [failures, meta, killswitch] = await pipeline.exec();

    const consecutiveFailures = typeof failures === "number" ? failures : parseInt(String(failures || "0"), 10) || 0;
    const tripMetadata = meta ? (typeof meta === "string" ? JSON.parse(meta) : meta) as TripMetadata : null;
    const isTripped = (killswitch === "true" || killswitch === true) && tripMetadata !== null;

    return {
      consecutiveFailures,
      isTripped,
      tripMetadata,
      threshold: FAILURE_THRESHOLD,
      cooldownSeconds: COOLDOWN_SECONDS,
    };
  } catch (err) {
    console.error("[CircuitBreaker] getCircuitBreakerStatus error:", err);
    return {
      consecutiveFailures: 0,
      isTripped: false,
      tripMetadata: null,
      threshold: FAILURE_THRESHOLD,
      cooldownSeconds: COOLDOWN_SECONDS,
    };
  }
}

// --- Internal ---

interface TripMetadata {
  trippedAt: string;
  consecutiveFailures: number;
  cooldownSeconds: number;
}

async function handleSuccess(): Promise<void> {
  // Reset failure counter
  const pipeline = redis.pipeline();
  pipeline.set(KEY_FAILURES, 0, { ex: FAILURE_TTL_SECONDS });
  pipeline.get(KEY_WAS_TRIPPED);
  const [, wasTripped] = await pipeline.exec();

  // If recovering from a trip, send recovery alert
  if (wasTripped) {
    await redis.del(KEY_WAS_TRIPPED);
    sendAlert(
      "[ASO Kitchen] Circuit breaker recovered",
      "Generation is working again. The circuit breaker has auto-recovered after the cooldown period.\n\nConsecutive failure counter has been reset."
    ).catch(() => {});
  }
}

async function handleFailure(): Promise<void> {
  // Increment failure counter with sliding TTL
  const pipeline = redis.pipeline();
  pipeline.incr(KEY_FAILURES);
  pipeline.expire(KEY_FAILURES, FAILURE_TTL_SECONDS);
  const [newCount] = await pipeline.exec();

  const count = typeof newCount === "number" ? newCount : parseInt(String(newCount || "0"), 10) || 0;

  if (count >= FAILURE_THRESHOLD) {
    await tripBreaker(count);
  }
}

async function tripBreaker(failureCount: number): Promise<void> {
  const meta: TripMetadata = {
    trippedAt: new Date().toISOString(),
    consecutiveFailures: failureCount,
    cooldownSeconds: COOLDOWN_SECONDS,
  };

  // Set killswitch with TTL (auto-recovers) + store trip metadata
  const pipeline = redis.pipeline();
  pipeline.set(KEY_KILLSWITCH, "true", { ex: COOLDOWN_SECONDS });
  pipeline.set(KEY_TRIP_META, JSON.stringify(meta), { ex: COOLDOWN_SECONDS });
  await pipeline.exec();

  // Set recovery flag (longer TTL so we can detect recovery after cooldown)
  await redis.set(KEY_WAS_TRIPPED, "true", { ex: WAS_TRIPPED_TTL_SECONDS });

  // Audit log (best-effort)
  logAdminAction(
    SYSTEM_USER_ID,
    SYSTEM_EMAIL,
    "circuit_breaker_trip",
    "killswitch",
    "global_generation_disabled",
    { consecutiveFailures: failureCount, cooldownSeconds: COOLDOWN_SECONDS }
  ).catch(() => {});

  // Email alert (fire-and-forget)
  sendAlert(
    "[ASO Kitchen] Circuit breaker TRIPPED - generation disabled",
    [
      `The circuit breaker has automatically disabled generation after ${failureCount} consecutive all-fail generations.`,
      "",
      `Tripped at: ${meta.trippedAt}`,
      `Auto-recovery in: ${COOLDOWN_SECONDS / 60} minutes`,
      "",
      "The killswitch:global_generation_disabled key has been set with a TTL.",
      "It will auto-expire and generation will resume automatically.",
      "",
      "To manually re-enable: toggle the kill switch off in the admin panel.",
      "To investigate: check Replicate status at https://replicate.com/status",
    ].join("\n")
  ).catch(() => {});
}
