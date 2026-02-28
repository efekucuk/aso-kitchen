import { NextRequest, NextResponse } from "next/server";
import { createPrediction, PredictionResult } from "@/lib/replicate";
import {
  buildRemixPrompt,
  buildLiveOpsPrompt,
  buildCreatePrompt,
  getVariationInstruction,
  buildBrandColorInstruction,
  buildReferenceInstruction,
} from "@/lib/prompts";
import { validateGenerateRequest } from "@/lib/validation";
import { sanitizePrompt } from "@/lib/security";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { deductCredits, refundCredits } from "@/lib/credits";
import { checkRateLimit } from "@/lib/rate-limit-redis";
import { isGenerationBlocked } from "@/lib/killswitch";
import { recordGenerationOutcome, recordGenerationError } from "@/lib/circuit-breaker";
import { apiError, ErrorCode } from "@/lib/errors";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { uploadImageFromUrl, getPresignedUrl } from "@/lib/r2";
import { eq, and, gte, inArray, isNull } from "drizzle-orm";

export async function POST(request: NextRequest) {
  // --- Auth ---
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId, plan } = authResult;

  // --- Rate limit ---
  const rl = await checkRateLimit(userId, plan);
  if (!rl.allowed) {
    const res = apiError(ErrorCode.RATE_LIMITED, "Too many requests. Please wait.", 429);
    res.headers.set("X-RateLimit-Remaining", String(rl.remaining));
    res.headers.set("X-RateLimit-Reset", String(rl.resetAt));
    return res;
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

  const validation = validateGenerateRequest(body);
  if (!validation.valid) {
    return apiError(ErrorCode.VALIDATION_ERROR, validation.error, 400);
  }

  const {
    mode,
    batchSize = 1,
    prompt,
    imageUrl,
    theme,
    appName,
    appDescription,
    genre,
    stylePreferences,
    resolution: rawResolution,
    brandColors,
    referenceImages: rawReferenceImages,
    parentGenerationId: rawParentGenId,
    parentResultIndex: rawParentResultIdx,
  } = body as Record<string, unknown>;

  const size = batchSize as number;

  // --- Atomic credit deduction (deduct BEFORE calling Replicate to prevent race conditions) ---
  const deducted = await deductCredits(userId, size, undefined, `Generate ${size} icon(s)`);
  if (!deducted) {
    return apiError(
      ErrorCode.INSUFFICIENT_CREDITS,
      `Not enough credits. You need ${size} credits.`,
      402
    );
  }

  // --- Concurrent generation guard ---
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
  const inProgress = await db
    .select({ id: generationResults.id })
    .from(generationResults)
    .innerJoin(generations, eq(generationResults.generationId, generations.id))
    .where(
      and(
        eq(generations.userId, userId),
        isNull(generationResults.completedAt),
        inArray(generationResults.status, ["starting", "processing"]),
        gte(generations.createdAt, tenMinutesAgo)
      )
    )
    .limit(1);

  if (inProgress.length > 0) {
    return apiError(
      ErrorCode.RATE_LIMITED,
      "You already have a generation in progress. Please wait for it to finish or cancel it.",
      429
    );
  }

  // Clamp to valid Replicate values
  const VALID_RES = new Set(["1K", "2K", "4K"]);
  const resolution = VALID_RES.has(rawResolution as string) ? rawResolution as string : "1K";

  try {
    let basePrompt: string;

    switch (mode) {
      case "remix":
        basePrompt = buildRemixPrompt(sanitizePrompt(prompt as string));
        break;
      case "liveops":
        basePrompt = buildLiveOpsPrompt(sanitizePrompt(theme as string));
        break;
      case "create":
        basePrompt = buildCreatePrompt(
          sanitizePrompt(appName as string),
          sanitizePrompt(appDescription as string),
          sanitizePrompt((genre as string) || "General"),
          stylePreferences ? sanitizePrompt(stylePreferences as string) : undefined
        );
        break;
      default:
        return apiError(ErrorCode.VALIDATION_ERROR, "Invalid mode.", 400);
    }

    // Append brand color instruction if provided
    const colorInstruction = Array.isArray(brandColors) && brandColors.length > 0
      ? buildBrandColorInstruction(brandColors as string[])
      : "";

    // Build image URL array: source icon (if any) + reference images
    const referenceImages = Array.isArray(rawReferenceImages) ? rawReferenceImages as string[] : [];
    const imageUrls = [imageUrl as string | undefined, ...referenceImages].filter(Boolean) as string[];

    // Append reference instruction if reference images are provided
    const referenceInstruction = referenceImages.length > 0
      ? buildReferenceInstruction(referenceImages.length)
      : "";

    // Validate parent generation ID (must belong to same user if provided)
    const parentGenerationId = typeof rawParentGenId === "string" ? rawParentGenId : null;
    const parentResultIndex = typeof rawParentResultIdx === "number" ? rawParentResultIdx : null;

    // Create generation record in DB
    const [generation] = await db.insert(generations).values({
      userId,
      mode: mode as string,
      tool: "icons",
      status: "processing",
      creditsCost: 0, // Will update after
      parentGenerationId,
      parentResultIndex,
      input: {
        batchSize: size,
        resolution,
        prompt,
        imageUrl,
        theme,
        appName,
        appDescription,
        genre,
        stylePreferences,
        brandColors,
        referenceImages: rawReferenceImages,
      },
    }).returning();

    const promises: Promise<PredictionResult>[] = [];

    for (let i = 0; i < size; i++) {
      const variation = size > 1
        ? getVariationInstruction(mode as string, i)
        : "";
      const fullPrompt = `${basePrompt}${colorInstruction}${referenceInstruction}${variation}`;
      promises.push(
        createPrediction(fullPrompt, imageUrls.length > 0 ? imageUrls : undefined, resolution as string)
      );
    }

    // Fire all predictions in parallel, but persist IDs as each resolves
    // so they survive page refresh
    const results: PredictionResult[] = new Array(size);
    await Promise.all(
      promises.map(async (p, i) => {
        const result = await p;
        results[i] = result;
        // Persist prediction ID to DB immediately
        if (result.predictionId) {
          await db.insert(generationResults).values({
            generationId: generation.id,
            predictionId: result.predictionId,
            status: result.status as "starting" | "processing" | "succeeded" | "failed",
            imageUrl: null,
            replicateUrl: result.imageUrl || null,
            resolution,
          }).catch(() => {});
        }
      })
    );

    // Upload succeeded images to R2 in parallel (Replicate CDN URLs expire)
    // Store R2 keys in DB, return presigned URLs to client
    const r2Keys: (string | null)[] = new Array(results.length).fill(null);
    const uploadPromises: Promise<{ index: number; r2Key: string; signedUrl: string }>[] = [];

    for (let i = 0; i < results.length; i++) {
      if (results[i].status === "succeeded" && results[i].imageUrl) {
        uploadPromises.push(
          (async (idx: number) => {
            const r2Key = await uploadImageFromUrl(
              results[idx].imageUrl!,
              userId,
              generation.id,
              idx
            );
            const signedUrl = await getPresignedUrl(r2Key);
            return { index: idx, r2Key, signedUrl };
          })(i)
        );
      }
    }

    const settled = await Promise.allSettled(uploadPromises);
    for (const outcome of settled) {
      if (outcome.status === "fulfilled") {
        const { index, r2Key, signedUrl } = outcome.value;
        r2Keys[index] = r2Key;
        results[index] = { ...results[index], imageUrl: signedUrl };
      } else {
        console.error("R2 upload failed:", outcome.reason);
      }
    }

    // Credits were pre-deducted. Refund any failed predictions.
    const succeededCount = results.filter((r) => r.status === "succeeded").length;
    const failedCount = results.filter((r) => r.status === "failed").length;

    if (failedCount > 0) {
      await refundCredits(userId, failedCount, generation.id, `Refund ${failedCount} failed prediction(s)`);
    }

    const actualCost = size - failedCount;

    // Update generation record with actual cost
    await db.update(generations).set({
      status: succeededCount > 0 ? "succeeded" : "processing",
      creditsCost: actualCost,
    }).where(eq(generations.id, generation.id)).catch(() => {});

    // Update generation results with R2 keys and final status
    for (let i = 0; i < results.length; i++) {
      const predId = results[i].predictionId;
      if (!predId) continue;
      await db
        .update(generationResults)
        .set({
          status: results[i].status as "starting" | "processing" | "succeeded" | "failed",
          imageUrl: r2Keys[i] || results[i].imageUrl || null,
          replicateUrl: results[i].imageUrl || null,
          completedAt: results[i].status === "succeeded" || results[i].status === "failed" ? new Date() : null,
        })
        .where(eq(generationResults.predictionId, predId))
        .catch(() => {});
    }

    return NextResponse.json({
      results,
      generationId: generation.id,
      creditsDeducted: actualCost,
    });
  } catch (error) {
    // Refund all pre-deducted credits on total failure
    await refundCredits(userId, size, undefined, "Generation failed — full refund");

    // Record error for circuit breaker (fire-and-forget)
    recordGenerationError().catch(() => {});
    console.error("Generate error:", error);
    const rawMessage =
      error instanceof Error ? error.message : "";
    if (rawMessage.includes("timed out") || rawMessage.includes("timeout")) {
      return apiError(ErrorCode.MODEL_TIMEOUT, "The AI model timed out. Please try again or reduce batch size.", 504);
    }
    return apiError(ErrorCode.MODEL_ERROR, "Generation failed. Please try again.", 500);
  }
}
