import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { refundCredits } from "@/lib/credits";
import { checkGeneralRateLimit } from "@/lib/rate-limit-redis";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { eq, and, ne } from "drizzle-orm";
import { apiError, ErrorCode } from "@/lib/errors";

export async function POST(request: NextRequest) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  // Rate limit
  const rl = await checkGeneralRateLimit(userId);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests. Please wait.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "Invalid JSON body.", 400);
  }

  const { generationId } = body as { generationId?: string };
  if (!generationId) {
    return apiError(ErrorCode.VALIDATION_ERROR, "generationId is required.", 400);
  }

  // Verify ownership
  const generation = await db.query.generations.findFirst({
    where: and(eq(generations.id, generationId), eq(generations.userId, userId)),
  });

  if (!generation) {
    return apiError(ErrorCode.VALIDATION_ERROR, "Generation not found.", 404);
  }

  // Mark as canceled (include userId to prevent TOCTOU race)
  await db
    .update(generations)
    .set({ status: "canceled" })
    .where(and(eq(generations.id, generationId), eq(generations.userId, userId)));

  // Count non-succeeded results to refund
  const results = await db.query.generationResults.findMany({
    where: eq(generationResults.generationId, generationId),
  });

  const nonSucceeded = results.filter((r) => r.status !== "succeeded").length;

  if (nonSucceeded > 0 && generation.creditsCost > 0) {
    const refundAmount = Math.min(nonSucceeded, generation.creditsCost);
    await refundCredits(userId, refundAmount, generationId, "Canceled generation");

    // Update generation cost
    await db
      .update(generations)
      .set({ creditsCost: generation.creditsCost - refundAmount })
      .where(eq(generations.id, generationId));
  }

  // Mark non-succeeded results as failed
  await db
    .update(generationResults)
    .set({ status: "failed" })
    .where(
      and(
        eq(generationResults.generationId, generationId),
        ne(generationResults.status, "succeeded")
      )
    );

  return NextResponse.json({
    canceled: true,
    refunded: nonSucceeded,
  });
}
