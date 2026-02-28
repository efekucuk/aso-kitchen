import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkGeneralRateLimit } from "@/lib/rate-limit-redis";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { apiError, ErrorCode } from "@/lib/errors";

interface LocalHistoryResult {
  imageUrl: string;
  thumbnailDataUrl?: string;
  resolution: string;
}

interface LocalHistoryItem {
  id: string;
  createdAt: number;
  mode: string;
  tool?: string;
  input: Record<string, unknown>;
  results: LocalHistoryResult[];
  label: string;
  favorite: boolean;
}

/**
 * One-time migration: POST an array of localStorage history items to import into the DB.
 */
export async function POST(request: NextRequest) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  const rl = await checkGeneralRateLimit(userId);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "Invalid JSON body.", 400);
  }

  const { items } = body as { items?: LocalHistoryItem[] };
  if (!Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ migrated: 0 });
  }

  // Limit migration batch size to prevent abuse
  const MAX_MIGRATION_ITEMS = 100;
  if (items.length > MAX_MIGRATION_ITEMS) {
    return apiError(
      ErrorCode.VALIDATION_ERROR,
      `Can only migrate up to ${MAX_MIGRATION_ITEMS} items per request.`,
      400
    );
  }

  let migrated = 0;

  for (const item of items) {
    // Basic validation: skip items with missing required fields
    if (!item.id || typeof item.id !== "string" || !item.mode || !item.createdAt) {
      continue;
    }

    try {
      // Insert generation record
      const [gen] = await db
        .insert(generations)
        .values({
          id: item.id,
          userId,
          mode: item.mode,
          tool: item.tool || "icons",
          status: "succeeded",
          creditsCost: 0, // Migrated items don't cost credits retroactively
          input: item.input,
          label: item.label,
          favorite: item.favorite,
          createdAt: new Date(item.createdAt),
        })
        .onConflictDoNothing()
        .returning();

      if (!gen) continue; // Already migrated

      // Insert results
      const resultValues = item.results.map((r) => ({
        generationId: gen.id,
        status: "succeeded" as const,
        imageUrl: r.imageUrl,
        replicateUrl: r.imageUrl,
        resolution: r.resolution || "1K",
      }));

      if (resultValues.length > 0) {
        await db.insert(generationResults).values(resultValues);
      }

      migrated++;
    } catch (err) {
      console.error(`Failed to migrate item ${item.id}:`, err);
      // Continue with other items
    }
  }

  return NextResponse.json({ migrated, total: items.length });
}
