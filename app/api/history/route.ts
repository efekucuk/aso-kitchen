import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { eq, desc, and, gte } from "drizzle-orm";

export async function GET(request: NextRequest) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId, plan } = authResult;

  const { searchParams } = new URL(request.url);
  const limit = Math.min(parseInt(searchParams.get("limit") || "50"), 100);
  const offset = parseInt(searchParams.get("offset") || "0");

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

  const history = items.map((gen) => ({
    id: gen.id,
    createdAt: gen.createdAt,
    mode: gen.mode,
    tool: gen.tool,
    status: gen.status,
    creditsCost: gen.creditsCost,
    input: gen.input,
    label: gen.label,
    favorite: gen.favorite,
    results: (resultsByGenId.get(gen.id) || []).map((r) => ({
      id: r.id,
      imageUrl: r.imageUrl,
      resolution: r.resolution,
      status: r.status,
    })),
  }));

  return NextResponse.json({
    items: history,
    hasMore: items.length === limit,
  });
}
