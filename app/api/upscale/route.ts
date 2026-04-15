import { NextRequest, NextResponse } from "next/server";
import { createPrediction } from "@/lib/replicate";
import { validateUpscaleRequest } from "@/lib/validation";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { deductCredits, refundCredits } from "@/lib/credits";
import { checkRateLimit } from "@/lib/rate-limit-redis";
import { isGenerationBlocked } from "@/lib/killswitch";
import { apiError, ErrorCode } from "@/lib/errors";
import { UPSCALE_CREDITS } from "@/lib/cost-config";
import { extractR2Key, getPresignedUrl } from "@/lib/r2";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";

export async function POST(request: NextRequest) {
  // --- Auth ---
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId, plan } = authResult;

  // --- Rate limit ---
  const rl = await checkRateLimit(userId, plan);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests. Please wait.", 429);
  }

  // --- Kill switch ---
  const killCheck = await isGenerationBlocked(plan);
  if (killCheck.blocked) {
    return NextResponse.json(
      { error: killCheck.reason, code: "SERVICE_UNAVAILABLE" },
      { status: 503 }
    );
  }

  // --- Parse & validate ---
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "Invalid JSON body.", 400);
  }

  const validation = validateUpscaleRequest(body);
  if (!validation.valid) {
    return apiError(ErrorCode.VALIDATION_ERROR, validation.error, 400);
  }

  const { imageUrl, prompt, resolution } = body as Record<string, string>;

  // --- Atomic credit deduction (deduct BEFORE calling Replicate) ---
  const creditCost = UPSCALE_CREDITS[resolution] ?? 1;
  const deducted = await deductCredits(userId, creditCost, undefined, `Upscale to ${resolution}`);
  if (!deducted) {
    return apiError(
      ErrorCode.INSUFFICIENT_CREDITS,
      `Not enough credits. You need ${creditCost} credits.`,
      402
    );
  }

  // --- Ownership check: verify image belongs to this user ---
  const r2Key = extractR2Key(imageUrl);

  if (r2Key) {
    // R2 keys follow pattern: generations/{userId}/{genId}/{index}.ext
    const keyParts = r2Key.split("/");
    // keyParts: ['generations', userId, genId, 'index.ext']
    if (keyParts[0] !== "generations" || keyParts[1] !== userId) {
      return apiError(ErrorCode.FORBIDDEN, "You can only upscale your own images.", 403);
    }
  } else {
    // Client may send a presigned URL while DB stores the raw key.
    // Try exact match first, then fall back to matching by raw key in DB.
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
      // Try extracting the key from the URL path (strip query params, bucket prefix)
      let keyFromUrl: string | null = null;
      try {
        const parsed = new URL(imageUrl);
        const bucket = process.env.R2_BUCKET_NAME || "aso-kitchen";
        const prefix = `/${bucket}/`;
        if (parsed.pathname.startsWith(prefix)) {
          keyFromUrl = parsed.pathname.slice(prefix.length);
        } else if (parsed.pathname.includes("/generations/")) {
          keyFromUrl = parsed.pathname.slice(parsed.pathname.indexOf("generations/"));
        }
      } catch {
        // Not a valid URL
      }

      if (!keyFromUrl) {
        return apiError(ErrorCode.FORBIDDEN, "You can only upscale your own images.", 403);
      }

      // Verify the extracted key belongs to this user
      const keyParts = keyFromUrl.split("/");
      if (keyParts[0] !== "generations" || keyParts[1] !== userId) {
        return apiError(ErrorCode.FORBIDDEN, "You can only upscale your own images.", 403);
      }

      // Verify it actually exists in DB
      const keyCheck = await db
        .select({ id: generationResults.id })
        .from(generationResults)
        .innerJoin(generations, eq(generationResults.generationId, generations.id))
        .where(
          and(
            eq(generations.userId, userId),
            eq(generationResults.imageUrl, keyFromUrl)
          )
        )
        .limit(1);

      if (keyCheck.length === 0) {
        return apiError(ErrorCode.FORBIDDEN, "You can only upscale your own images.", 403);
      }
    }
  }

  // If it's an R2 key/URL, generate a presigned URL for Replicate to fetch
  const replicateImageUrl = r2Key ? await getPresignedUrl(r2Key) : imageUrl;

  try {
    const result = await createPrediction(
      prompt ||
        "Upscale this app icon to higher resolution. Maintain exact same design, colors, shapes, and style. The icon should fill the entire square canvas.",
      [replicateImageUrl],
      resolution
    );

    // If the prediction failed, refund the pre-deducted credits
    if (result.status === "failed") {
      await refundCredits(userId, creditCost, undefined, `Upscale refund — model failed`);
      return apiError(
        ErrorCode.MODEL_ERROR,
        `Upscale to ${resolution} failed — the model timed out. Try a lower resolution.`,
        502
      );
    }

    return NextResponse.json({ result });
  } catch (error) {
    // Refund on unexpected error
    await refundCredits(userId, creditCost, undefined, `Upscale refund — error`);
    console.error("Upscale error:", error);
    const message =
      error instanceof Error ? error.message : "Upscale failed";
    if (message.includes("timed out") || message.includes("timeout")) {
      return apiError(ErrorCode.MODEL_TIMEOUT, "Upscale timed out. Please try again.", 504);
    }
    return apiError(ErrorCode.MODEL_ERROR, "Upscale failed. Please try again.", 500);
  }
}
