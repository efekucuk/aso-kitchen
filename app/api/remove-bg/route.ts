import { NextRequest, NextResponse } from "next/server";
import { removeBackground } from "@/lib/replicate";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit-redis";
import { apiError, ErrorCode } from "@/lib/errors";
import { extractR2Key, getPresignedUrl } from "@/lib/r2";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";

export async function POST(request: NextRequest) {
  // --- Auth (no credit cost for post-processing) ---
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId, plan } = authResult;

  // --- Rate limit ---
  const rl = await checkRateLimit(userId, plan);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests. Please wait.", 429);
  }

  // --- Parse & validate ---
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "Invalid JSON body.", 400);
  }

  if (
    !body ||
    typeof body !== "object" ||
    typeof (body as Record<string, unknown>).imageUrl !== "string"
  ) {
    return apiError(
      ErrorCode.VALIDATION_ERROR,
      "Request body must include a valid imageUrl string.",
      400
    );
  }

  const { imageUrl } = body as { imageUrl: string };

  try {
    new URL(imageUrl);
  } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "imageUrl must be a valid URL.", 400);
  }

  // --- Ownership check: verify image belongs to this user ---
  const r2Key = extractR2Key(imageUrl);

  if (r2Key) {
    // R2 keys follow pattern: generations/{userId}/{genId}/{index}.ext
    const keyParts = r2Key.split("/");
    // keyParts: ['generations', userId, genId, 'index.ext']
    if (keyParts[0] !== "generations" || keyParts[1] !== userId) {
      return apiError(ErrorCode.FORBIDDEN, "You can only process your own images.", 403);
    }
  } else {
    // For non-R2 URLs (e.g. Replicate CDN), verify it exists in user's generation results
    const ownerCheck = await db
      .select({ id: generationResults.id })
      .from(generationResults)
      .innerJoin(generations, eq(generationResults.generationId, generations.id))
      .where(
        and(
          eq(generations.userId, userId),
          eq(generationResults.imageUrl, imageUrl)
        )
      )
      .limit(1);

    if (ownerCheck.length === 0) {
      return apiError(ErrorCode.FORBIDDEN, "You can only process your own images.", 403);
    }
  }

  // If it's an R2 key/URL, generate a presigned URL for Replicate to fetch
  const replicateImageUrl = r2Key ? await getPresignedUrl(r2Key) : imageUrl;

  try {
    const resultUrl = await removeBackground(replicateImageUrl);
    return NextResponse.json({ imageUrl: resultUrl });
  } catch (error) {
    console.error("Background removal error:", error);
    const message =
      error instanceof Error ? error.message : "Background removal failed";
    return apiError(ErrorCode.BG_REMOVAL_FAILED, message, 500);
  }
}
