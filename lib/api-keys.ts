import { db } from "@/lib/db";
import { apiKeys } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";

const API_KEY_PREFIX = "ask_";

/**
 * Generate a new API key. Returns the raw key (only shown once) and the prefix for display.
 */
export async function generateApiKey(
  userId: string,
  name: string
): Promise<{ rawKey: string; prefix: string; id: string }> {
  // Generate random key: ask_ + 40 random hex chars
  const randomBytes = new Uint8Array(20);
  crypto.getRandomValues(randomBytes);
  const hex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const rawKey = `${API_KEY_PREFIX}${hex}`;

  // Hash for storage
  const hashedKey = await hashKey(rawKey);
  const prefix = rawKey.slice(0, 12); // "ask_" + first 8 hex chars

  const [key] = await db
    .insert(apiKeys)
    .values({
      userId,
      hashedKey,
      name,
      prefix,
    })
    .returning();

  return { rawKey, prefix, id: key.id };
}

/**
 * Validate an API key. Returns the user ID if valid, null otherwise.
 */
export async function validateApiKey(
  rawKey: string
): Promise<{ userId: string; plan: string } | null> {
  if (!rawKey.startsWith(API_KEY_PREFIX)) {
    return null;
  }

  const hashedKey = await hashKey(rawKey);

  const key = await db.query.apiKeys.findFirst({
    where: and(
      eq(apiKeys.hashedKey, hashedKey),
      eq(apiKeys.revoked, false)
    ),
  });

  if (!key) return null;

  // Check expiry
  if (key.expiresAt && key.expiresAt < new Date()) {
    return null;
  }

  // Update last used timestamp (fire and forget)
  db.update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, key.id))
    .catch(() => {});

  // Get user plan — reject if user was deleted
  const user = await db.query.users.findFirst({
    where: eq(
      (await import("@/lib/db/schema")).users.id,
      key.userId
    ),
  });

  if (!user) {
    return null; // User was deleted, key is orphaned
  }

  return {
    userId: key.userId,
    plan: user.plan || "free",
  };
}

/**
 * Revoke an API key.
 */
export async function revokeApiKey(
  userId: string,
  keyId: string
): Promise<boolean> {
  const result = await db
    .update(apiKeys)
    .set({ revoked: true })
    .where(and(eq(apiKeys.id, keyId), eq(apiKeys.userId, userId)))
    .returning();

  return result.length > 0;
}

/**
 * List API keys for a user (without hashed key).
 */
export async function listApiKeys(userId: string) {
  return db.query.apiKeys.findMany({
    where: and(eq(apiKeys.userId, userId), eq(apiKeys.revoked, false)),
    columns: {
      id: true,
      name: true,
      prefix: true,
      lastUsedAt: true,
      createdAt: true,
      expiresAt: true,
    },
  });
}

/**
 * Hash an API key with SHA-256.
 */
async function hashKey(key: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(key);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}
