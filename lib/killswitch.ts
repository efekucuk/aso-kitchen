import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

let killSwitchCache: { data: { globalDisabled: boolean; freeDisabled: boolean; maintenance: boolean }; expiry: number } | null = null;

const KILL_SWITCH_KEYS = [
  "global_generation_disabled",
  "free_generation_disabled",
  "maintenance_mode",
] as const;

export type KillSwitchKey = (typeof KILL_SWITCH_KEYS)[number];

export interface KillSwitchState {
  key: KillSwitchKey;
  enabled: boolean;
}

export async function getAllKillSwitches(): Promise<KillSwitchState[]> {
  try {
    const results = await Promise.all(
      KILL_SWITCH_KEYS.map(async (key) => {
        const value = await redis.get(`killswitch:${key}`);
        return { key, enabled: value === "true" || value === true };
      })
    );
    return results;
  } catch (error) {
    console.error("Failed to read kill switches:", error);
    // Fail-open: if Redis is down, don't block anything
    return KILL_SWITCH_KEYS.map((key) => ({ key, enabled: false }));
  }
}

export async function setKillSwitch(
  key: KillSwitchKey,
  enabled: boolean
): Promise<void> {
  await redis.set(`killswitch:${key}`, String(enabled));

  // When disabling generation killswitch, also reset the circuit breaker
  // failure counter so it doesn't re-trip on the next single failure
  if (!enabled && key === "global_generation_disabled") {
    await Promise.all([
      redis.del("cb:consecutive_failures"),
      redis.del("cb:trip_metadata"),
      redis.del("cb:was_tripped"),
    ]).catch(() => {}); // best-effort
  }

  // Invalidate in-memory cache so the change takes effect immediately
  killSwitchCache = null;
}

export async function isGenerationBlocked(
  plan: string
): Promise<{ blocked: boolean; reason?: string }> {
  let switches: { globalDisabled: boolean; freeDisabled: boolean; maintenance: boolean };

  if (killSwitchCache && Date.now() < killSwitchCache.expiry) {
    switches = killSwitchCache.data;
  } else {
    try {
      const [globalRaw, freeRaw, maintenanceRaw] = await Promise.all([
        redis.get("killswitch:global_generation_disabled"),
        redis.get("killswitch:free_generation_disabled"),
        redis.get("killswitch:maintenance_mode"),
      ]);

      switches = {
        globalDisabled: globalRaw === "true" || globalRaw === true,
        freeDisabled: freeRaw === "true" || freeRaw === true,
        maintenance: maintenanceRaw === "true" || maintenanceRaw === true,
      };

      killSwitchCache = { data: switches, expiry: Date.now() + 30_000 };
    } catch (error) {
      console.error("Kill switch check failed:", error);
      // Fail-open: don't block generation if Redis is down
      return { blocked: false };
    }
  }

  if (switches.maintenance) {
    return { blocked: true, reason: "The service is temporarily under maintenance. Please try again later." };
  }

  if (switches.globalDisabled) {
    return { blocked: true, reason: "Generation is temporarily disabled. Please try again later." };
  }

  if (switches.freeDisabled && plan === "free") {
    return { blocked: true, reason: "Generation is temporarily unavailable for free accounts. Please try again later or upgrade your plan." };
  }

  return { blocked: false };
}

export const KILL_SWITCH_LABELS: Record<KillSwitchKey, { label: string; description: string }> = {
  global_generation_disabled: {
    label: "Disable All Generation",
    description: "Blocks all image generation for every user. Use during outages or Replicate issues.",
  },
  free_generation_disabled: {
    label: "Disable Free Generation",
    description: "Blocks generation for free-tier users only. Use to reduce costs during traffic spikes.",
  },
  maintenance_mode: {
    label: "Maintenance Mode",
    description: "Blocks all generation with a maintenance message. Use during planned downtime.",
  },
};
