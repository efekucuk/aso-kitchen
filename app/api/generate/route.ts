import { NextRequest } from "next/server";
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
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkCredits, deductCredits } from "@/lib/credits";
import { checkRateLimit } from "@/lib/rate-limit-redis";
import { apiError, ErrorCode } from "@/lib/errors";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { uploadImageFromUrl } from "@/lib/r2";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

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
  } = body as Record<string, unknown>;

  const size = batchSize as number;

  // --- Credit check ---
  const creditCheck = await checkCredits(userId, size);
  if (!creditCheck.allowed) {
    return apiError(
      ErrorCode.INSUFFICIENT_CREDITS,
      `Not enough credits. You need ${size} but have ${creditCheck.remaining}.`,
      402
    );
  }

  // Clamp to valid Replicate values
  const VALID_RES = new Set(["1K", "2K", "4K"]);
  const resolution = VALID_RES.has(rawResolution as string) ? rawResolution as string : "1K";

  try {
    let basePrompt: string;

    switch (mode) {
      case "remix":
        basePrompt = buildRemixPrompt(prompt as string);
        break;
      case "liveops":
        basePrompt = buildLiveOpsPrompt(theme as string);
        break;
      case "create":
        basePrompt = buildCreatePrompt(
          appName as string,
          appDescription as string,
          (genre as string) || "General",
          stylePreferences as string | undefined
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

    // Create generation record in DB
    const [generation] = await db.insert(generations).values({
      userId,
      mode: mode as string,
      tool: "icons",
      status: "processing",
      creditsCost: 0, // Will update after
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

    const results = await Promise.all(promises);

    // Upload succeeded images to R2 (Replicate CDN URLs expire)
    for (let i = 0; i < results.length; i++) {
      if (results[i].status === "succeeded" && results[i].imageUrl) {
        try {
          const r2Url = await uploadImageFromUrl(
            results[i].imageUrl!,
            userId,
            generation.id,
            i
          );
          results[i] = { ...results[i], imageUrl: r2Url };
        } catch (err) {
          console.error(`R2 upload failed for result ${i}:`, err);
          // Keep Replicate URL as fallback
        }
      }
    }

    // Count succeeded images and deduct credits
    const succeededCount = results.filter((r) => r.status === "succeeded").length;
    const pendingCount = results.filter((r) => r.status !== "succeeded" && r.status !== "failed").length;
    const totalCredits = succeededCount + pendingCount; // Charge for pending (will refund if failed)

    if (totalCredits > 0) {
      const deducted = await deductCredits(userId, totalCredits, generation.id);
      if (!deducted) {
        return apiError(
          ErrorCode.INSUFFICIENT_CREDITS,
          "Credits were consumed by another request. Please try again.",
          402
        );
      }
    }

    // Update generation record
    await db.update(generations).set({
      status: succeededCount > 0 ? "succeeded" : "processing",
      creditsCost: totalCredits,
    }).where(eq(generations.id, generation.id)).catch(() => {
      // Non-critical: best-effort update
    });

    // Insert generation results
    const resultInserts = results.map((r) => ({
      generationId: generation.id,
      predictionId: r.predictionId || null,
      status: r.status as "starting" | "processing" | "succeeded" | "failed",
      imageUrl: r.imageUrl || null,
      replicateUrl: r.imageUrl || null,
      resolution,
    }));

    if (resultInserts.length > 0) {
      await db.insert(generationResults).values(resultInserts).catch(() => {
        // Non-critical
      });
    }

    return NextResponse.json({
      results,
      generationId: generation.id,
      creditsDeducted: totalCredits,
    });
  } catch (error) {
    console.error("Generate error:", error);
    const message =
      error instanceof Error ? error.message : "Generation failed";
    if (message.includes("timed out") || message.includes("timeout")) {
      return apiError(ErrorCode.MODEL_TIMEOUT, message, 504);
    }
    return apiError(ErrorCode.MODEL_ERROR, message, 500);
  }
}
