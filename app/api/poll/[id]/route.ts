import { NextRequest, NextResponse } from "next/server";
import { pollPrediction } from "@/lib/replicate";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkPollRateLimit } from "@/lib/rate-limit-redis";
import { apiError, ErrorCode } from "@/lib/errors";
import { uploadImageFromUrl, getPresignedUrl } from "@/lib/r2";
import { db } from "@/lib/db";
import { generationResults, generations } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // Auth required (no credit cost)
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;

  // Rate limit (100/min for polling)
  const rl = await checkPollRateLimit(authResult.userId);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many poll requests.", 429);
  }

  try {
    const { id } = await params;

    // Ownership check: verify this prediction belongs to the authenticated user
    const ownerCheck = await db
      .select({
        id: generationResults.id,
        generationId: generationResults.generationId,
      })
      .from(generationResults)
      .innerJoin(generations, eq(generationResults.generationId, generations.id))
      .where(
        and(
          eq(generations.userId, authResult.userId),
          eq(generationResults.predictionId, id)
        )
      )
      .limit(1);

    if (ownerCheck.length === 0) {
      return apiError(ErrorCode.FORBIDDEN, "You can only poll your own predictions.", 403);
    }

    const result = await pollPrediction(id);

    // Save metrics and completedAt when prediction finishes
    if (result.status === "succeeded" || result.status === "failed") {
      const dbUpdates: Record<string, unknown> = {
        completedAt: new Date(),
        ...(result.metrics ? { replicateMetrics: result.metrics } : {}),
      };

      // Upload succeeded image to R2 (Replicate CDN URLs expire)
      if (result.status === "succeeded" && result.imageUrl) {
        try {
          // Determine result index from predictionId ordering
          const allResults = await db
            .select({ predictionId: generationResults.predictionId })
            .from(generationResults)
            .where(eq(generationResults.generationId, ownerCheck[0].generationId))
            .orderBy(generationResults.id);
          const resultIndex = allResults.findIndex((r) => r.predictionId === id);

          const r2Key = await uploadImageFromUrl(
            result.imageUrl,
            authResult.userId,
            ownerCheck[0].generationId,
            resultIndex >= 0 ? resultIndex : 0
          );
          dbUpdates.imageUrl = r2Key;

          // Return presigned URL to client
          result.imageUrl = await getPresignedUrl(r2Key);
        } catch (err) {
          console.error(`R2 upload failed during poll for ${id}:`, err);
          // Keep Replicate URL as fallback
        }
      }

      await db
        .update(generationResults)
        .set(dbUpdates)
        .where(eq(generationResults.predictionId, id))
        .catch(() => {
          // Non-critical: best-effort update
        });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Poll error:", error);
    return NextResponse.json(
      { error: "Failed to poll prediction" },
      { status: 500 }
    );
  }
}
