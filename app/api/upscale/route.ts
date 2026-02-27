import { NextRequest, NextResponse } from "next/server";
import { createPrediction } from "@/lib/replicate";
import { validateUpscaleRequest } from "@/lib/validation";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkCredits, deductCredits } from "@/lib/credits";
import { checkRateLimit } from "@/lib/rate-limit-redis";
import { apiError, ErrorCode } from "@/lib/errors";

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

  // --- Credit check (1 credit for upscale) ---
  const creditCheck = await checkCredits(userId, 1);
  if (!creditCheck.allowed) {
    return apiError(
      ErrorCode.INSUFFICIENT_CREDITS,
      `Not enough credits. You need 1 but have ${creditCheck.remaining}.`,
      402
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

  try {
    const result = await createPrediction(
      prompt ||
        "Upscale this app icon to higher resolution. Maintain exact same design, colors, shapes, and style. The icon should fill the entire square canvas.",
      [imageUrl],
      resolution
    );

    // Deduct 1 credit on success
    if (result.status === "succeeded") {
      await deductCredits(userId, 1, undefined, "Upscale generation");
    }

    return NextResponse.json({ result });
  } catch (error) {
    console.error("Upscale error:", error);
    const message =
      error instanceof Error ? error.message : "Upscale failed";
    if (message.includes("timed out") || message.includes("timeout")) {
      return apiError(ErrorCode.MODEL_TIMEOUT, message, 504);
    }
    return apiError(ErrorCode.MODEL_ERROR, message, 500);
  }
}
