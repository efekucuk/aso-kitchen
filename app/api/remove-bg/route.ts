import { NextRequest, NextResponse } from "next/server";
import { removeBackground } from "@/lib/replicate";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit-redis";
import { apiError, ErrorCode } from "@/lib/errors";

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

  try {
    const resultUrl = await removeBackground(imageUrl);
    return NextResponse.json({ imageUrl: resultUrl });
  } catch (error) {
    console.error("Background removal error:", error);
    const message =
      error instanceof Error ? error.message : "Background removal failed";
    return apiError(ErrorCode.BG_REMOVAL_FAILED, message, 500);
  }
}
