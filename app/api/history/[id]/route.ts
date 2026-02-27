import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { generations, generationResults } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { apiError, ErrorCode } from "@/lib/errors";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;
  const { id } = await params;

  const generation = await db.query.generations.findFirst({
    where: and(eq(generations.id, id), eq(generations.userId, userId)),
  });

  if (!generation) {
    return apiError(ErrorCode.VALIDATION_ERROR, "Not found.", 404);
  }

  const results = await db.query.generationResults.findMany({
    where: eq(generationResults.generationId, id),
  });

  return NextResponse.json({
    ...generation,
    results: results.map((r) => ({
      id: r.id,
      imageUrl: r.imageUrl,
      resolution: r.resolution,
      status: r.status,
    })),
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;
  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "Invalid JSON body.", 400);
  }

  const { label, favorite } = body as { label?: string; favorite?: boolean };

  const updates: Record<string, unknown> = {};
  if (label !== undefined) updates.label = label;
  if (favorite !== undefined) updates.favorite = favorite;

  if (Object.keys(updates).length === 0) {
    return apiError(ErrorCode.VALIDATION_ERROR, "No fields to update.", 400);
  }

  const result = await db
    .update(generations)
    .set(updates)
    .where(and(eq(generations.id, id), eq(generations.userId, userId)))
    .returning();

  if (result.length === 0) {
    return apiError(ErrorCode.VALIDATION_ERROR, "Not found.", 404);
  }

  return NextResponse.json(result[0]);
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;
  const { id } = await params;

  const result = await db
    .delete(generations)
    .where(and(eq(generations.id, id), eq(generations.userId, userId)))
    .returning();

  if (result.length === 0) {
    return apiError(ErrorCode.VALIDATION_ERROR, "Not found.", 404);
  }

  return NextResponse.json({ deleted: true });
}
