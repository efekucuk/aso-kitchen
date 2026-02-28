import { NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkGeneralRateLimit } from "@/lib/rate-limit-redis";
import { apiError, ErrorCode } from "@/lib/errors";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { eq, and, gte, inArray, isNull } from "drizzle-orm";

export async function GET() {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  const rl = await checkGeneralRateLimit(userId);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }

  try {
    // Find generation results that are still in-flight (no completedAt, status starting/processing)
    // Only look at generations created within the last 10 minutes to avoid stale predictions
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

    const pendingResults = await db
      .select({
        generationId: generations.id,
        mode: generations.mode,
        input: generations.input,
        parentGenerationId: generations.parentGenerationId,
        parentResultIndex: generations.parentResultIndex,
        generationCreatedAt: generations.createdAt,
        resultId: generationResults.id,
        predictionId: generationResults.predictionId,
        resultStatus: generationResults.status,
        resolution: generationResults.resolution,
      })
      .from(generationResults)
      .innerJoin(generations, eq(generationResults.generationId, generations.id))
      .where(
        and(
          eq(generations.userId, userId),
          isNull(generationResults.completedAt),
          inArray(generationResults.status, ["starting", "processing"]),
          gte(generations.createdAt, tenMinutesAgo)
        )
      );

    if (pendingResults.length === 0) {
      return NextResponse.json({ pending: [] });
    }

    // Group results by generation
    const grouped = new Map<
      string,
      {
        generationId: string;
        mode: string;
        input: unknown;
        parentGenerationId: string | null;
        parentResultIndex: number | null;
        createdAt: number;
        results: {
          predictionId: string;
          status: string;
          resolution: string;
        }[];
      }
    >();

    for (const row of pendingResults) {
      if (!row.predictionId) continue;

      if (!grouped.has(row.generationId)) {
        grouped.set(row.generationId, {
          generationId: row.generationId,
          mode: row.mode,
          input: row.input,
          parentGenerationId: row.parentGenerationId,
          parentResultIndex: row.parentResultIndex,
          createdAt: row.generationCreatedAt.getTime(),
          results: [],
        });
      }

      grouped.get(row.generationId)!.results.push({
        predictionId: row.predictionId,
        status: row.resultStatus,
        resolution: row.resolution,
      });
    }

    return NextResponse.json({ pending: Array.from(grouped.values()) });
  } catch (error) {
    console.error("Pending generations error:", error);
    return NextResponse.json(
      { error: "Failed to fetch pending generations" },
      { status: 500 }
    );
  }
}
