import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkGeneralRateLimit } from "@/lib/rate-limit-redis";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { apiError, ErrorCode } from "@/lib/errors";
import { deleteImage, getPresignedUrls, extractR2Key } from "@/lib/r2";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  const rl = await checkGeneralRateLimit(userId);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }
  const { id } = await params;

  const generation = await db.query.generations.findFirst({
    where: and(eq(generations.id, id), eq(generations.userId, userId)),
  });

  if (!generation) {
    return apiError(ErrorCode.VALIDATION_ERROR, "Not found.", 404);
  }

  const results = await db.query.generationResults.findMany({
    where: eq(generationResults.generationId, id),
  });

  // Sign R2 keys before returning
  const imageKeys = results.filter((r) => r.imageUrl).map((r) => r.imageUrl!);
  const signedUrls = imageKeys.length > 0
    ? await getPresignedUrls(imageKeys)
    : new Map<string, string>();

  return NextResponse.json({
    ...generation,
    parentGenerationId: generation.parentGenerationId,
    parentResultIndex: generation.parentResultIndex,
    results: results.map((r) => ({
      id: r.id,
      imageUrl: r.imageUrl ? (signedUrls.get(r.imageUrl) || r.imageUrl) : r.imageUrl,
      resolution: r.resolution,
      status: r.status,
    })),
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  const rl2 = await checkGeneralRateLimit(userId);
  if (!rl2.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }
  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "Invalid JSON body.", 400);
  }

  const { label, favorite } = body as { label?: unknown; favorite?: unknown };

  const updates: Record<string, unknown> = {};
  if (label !== undefined) {
    if (typeof label !== "string" || label.length > 500) {
      return apiError(ErrorCode.VALIDATION_ERROR, "Label must be a string (max 500 chars).", 400);
    }
    updates.label = label;
  }
  if (favorite !== undefined) {
    if (typeof favorite !== "boolean") {
      return apiError(ErrorCode.VALIDATION_ERROR, "Favorite must be a boolean.", 400);
    }
    updates.favorite = favorite;
  }

  if (Object.keys(updates).length === 0) {
    return apiError(ErrorCode.VALIDATION_ERROR, "No fields to update.", 400);
  }

  const result = await db
    .update(generations)
    .set(updates)
    .where(and(eq(generations.id, id), eq(generations.userId, userId)))
    .returning();

  if (result.length === 0) {
    return apiError(ErrorCode.VALIDATION_ERROR, "Not found.", 404);
  }

  return NextResponse.json(result[0]);
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  const rl3 = await checkGeneralRateLimit(userId);
  if (!rl3.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }
  const { id } = await params;

  // Verify ownership
  const generation = await db.query.generations.findFirst({
    where: and(eq(generations.id, id), eq(generations.userId, userId)),
  });

  if (!generation) {
    return apiError(ErrorCode.VALIDATION_ERROR, "Not found.", 404);
  }

  // Fetch result image URLs before deleting
  const results = await db.query.generationResults.findMany({
    where: eq(generationResults.generationId, id),
  });

  // Delete images from R2 (best-effort, don't block on failures)
  await Promise.allSettled(
    results
      .filter((r) => r.imageUrl)
      .map((r) => {
        const key = extractR2Key(r.imageUrl!);
        return key ? deleteImage(key) : Promise.resolve();
      })
  );

  // Delete from DB (cascade deletes generation_results)
  await db
    .delete(generations)
    .where(and(eq(generations.id, id), eq(generations.userId, userId)));

  return NextResponse.json({ deleted: true });
}
