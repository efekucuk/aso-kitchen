import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkGeneralRateLimit } from "@/lib/rate-limit-redis";
import { apiError, ErrorCode } from "@/lib/errors";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { eq, desc, and, gte } from "drizzle-orm";
import { getPresignedUrls } from "@/lib/r2";

export async function GET(request: NextRequest) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId, plan } = authResult;

  const rl = await checkGeneralRateLimit(userId);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }

  const { searchParams } = new URL(request.url);
  const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);
  const offset = parseInt(searchParams.get("offset") || "0", 10);

  // Free users: 24h history only
  const timeFilter =
    plan === "free"
      ? gte(generations.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000))
      : undefined;

  const where = timeFilter
    ? and(eq(generations.userId, userId), timeFilter)
    : eq(generations.userId, userId);

  const items = await db.query.generations.findMany({
    where,
    orderBy: [desc(generations.createdAt)],
    limit,
    offset,
    with: {
      // Drizzle doesn't support `with` on basic queries without relations defined,
      // so we'll fetch results separately
    },
  });

  // Fetch results for each generation
  const generationIds = items.map((g) => g.id);
  const allResults =
    generationIds.length > 0
      ? await db.query.generationResults.findMany({
          where: (r, { inArray }) => inArray(r.generationId, generationIds),
        })
      : [];

  // Group results by generation ID
  const resultsByGenId = new Map<string, typeof allResults>();
  for (const r of allResults) {
    const existing = resultsByGenId.get(r.generationId) || [];
    existing.push(r);
    resultsByGenId.set(r.generationId, existing);
  }

  // Collect all image URLs/keys that need signing
  const allImageKeys: string[] = [];
  for (const results of resultsByGenId.values()) {
    for (const r of results) {
      if (r.imageUrl) allImageKeys.push(r.imageUrl);
    }
  }

  // Batch-sign all R2 keys (non-R2 URLs pass through unchanged)
  const signedUrls = allImageKeys.length > 0
    ? await getPresignedUrls(allImageKeys)
    : new Map<string, string>();

  const history = items
    .map((gen) => ({
      id: gen.id,
      createdAt: gen.createdAt,
      mode: gen.mode,
      tool: gen.tool,
      status: gen.status,
      creditsCost: gen.creditsCost,
      input: gen.input,
      label: gen.label,
      favorite: gen.favorite,
      parentGenerationId: gen.parentGenerationId,
      parentResultIndex: gen.parentResultIndex,
      results: (resultsByGenId.get(gen.id) || [])
        .filter((r) => r.imageUrl)
        .map((r) => ({
          id: r.id,
          imageUrl: signedUrls.get(r.imageUrl!) || r.imageUrl,
          resolution: r.resolution,
          status: r.status,
        })),
    }))
    .filter((gen) => gen.results.length > 0 || gen.status === "processing");

  return NextResponse.json({
    items: history,
    hasMore: items.length === limit,
  });
}
