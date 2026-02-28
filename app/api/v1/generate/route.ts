import { NextRequest, NextResponse } from "next/server";
import { validateApiKey } from "@/lib/api-keys";
import { deductCredits, refundCredits } from "@/lib/credits";
import { checkRateLimit } from "@/lib/rate-limit-redis";
import { createPrediction } from "@/lib/replicate";
import {
  buildRemixPrompt,
  buildLiveOpsPrompt,
  buildCreatePrompt,
} from "@/lib/prompts";
import { validateGenerateRequest } from "@/lib/validation";
import { sanitizePrompt } from "@/lib/security";
import { apiError, ErrorCode } from "@/lib/errors";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { uploadImageFromUrl } from "@/lib/r2";

export async function POST(request: NextRequest) {
  // --- API key auth ---
  const authHeader = request.headers.get("authorization");
  const apiKey = authHeader?.replace("Bearer ", "");

  if (!apiKey) {
    return apiError(ErrorCode.UNAUTHORIZED, "API key required.", 401);
  }

  const keyResult = await validateApiKey(apiKey);
  if (!keyResult) {
    return apiError(ErrorCode.UNAUTHORIZED, "Invalid API key.", 401);
  }

  // Studio plan only
  if (keyResult.plan !== "studio") {
    return apiError(
      ErrorCode.FORBIDDEN,
      "API access requires a Studio plan.",
      403
    );
  }

  const { userId, plan } = keyResult;

  // --- Rate limit (60 req/min for Studio API) ---
  const rl = await checkRateLimit(`api:${userId}`, plan);
  if (!rl.allowed) {
    const res = apiError(ErrorCode.RATE_LIMITED, "Rate limit exceeded.", 429);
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
  } = body as Record<string, unknown>;

  const size = batchSize as number;

  // --- Atomic credit deduction (deduct BEFORE calling Replicate) ---
  const deducted = await deductCredits(userId, size, undefined, `API generation (${size} icon(s))`);
  if (!deducted) {
    return apiError(
      ErrorCode.INSUFFICIENT_CREDITS,
      `Insufficient credits. Need ${size} credits.`,
      402
    );
  }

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

    const imageUrls = imageUrl ? [imageUrl as string] : undefined;

    // Create generation record
    const [generation] = await db.insert(generations).values({
      userId,
      mode: mode as string,
      tool: "icons",
      status: "processing",
      creditsCost: 0,
      input: { batchSize: size, resolution, prompt, imageUrl, theme, appName, appDescription, genre, stylePreferences },
    }).returning();

    // Run predictions
    const results = await Promise.all(
      Array.from({ length: size }, () =>
        createPrediction(basePrompt, imageUrls, resolution)
      )
    );

    // Upload to R2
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
        } catch {
          // Keep Replicate URL as fallback
        }
      }
    }

    // Credits were pre-deducted. Refund any failed predictions.
    const failedCount = results.filter((r) => r.status === "failed").length;

    if (failedCount > 0) {
      await refundCredits(userId, failedCount, generation.id, `API refund — ${failedCount} failed`);
    }

    const actualCost = size - failedCount;

    // Save results
    const resultInserts = results.map((r) => ({
      generationId: generation.id,
      predictionId: r.predictionId || null,
      status: r.status as "starting" | "processing" | "succeeded" | "failed",
      imageUrl: r.imageUrl || null,
      replicateUrl: r.imageUrl || null,
      resolution,
    }));

    if (resultInserts.length > 0) {
      await db.insert(generationResults).values(resultInserts).catch(() => {});
    }

    return NextResponse.json({
      id: generation.id,
      results: results.map((r) => ({
        status: r.status,
        imageUrl: r.imageUrl || null,
      })),
      creditsDeducted: actualCost,
    });
  } catch (error) {
    // Refund all pre-deducted credits on total failure
    await refundCredits(userId, size, undefined, "API generation failed — full refund");
    console.error("API v1 generate error:", error);
    return apiError(ErrorCode.MODEL_ERROR, "Generation failed. Please try again.", 500);
  }
}
