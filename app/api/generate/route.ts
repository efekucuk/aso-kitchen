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
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { apiError, ErrorCode } from "@/lib/errors";
import { NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  // --- Rate limit ---
  const ip = getClientIp(request);
  const rl = rateLimit(ip, 10);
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

  // Clamp to valid Replicate values — "0.5K" or anything else falls back to "1K"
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

    const promises: Promise<PredictionResult>[] = [];
    const size = batchSize as number;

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

    return NextResponse.json({ results });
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
