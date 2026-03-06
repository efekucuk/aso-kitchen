import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkGeneralRateLimit } from "@/lib/rate-limit-redis";
import { generateApiKey, listApiKeys, revokeApiKey } from "@/lib/api-keys";
import { apiError, ErrorCode } from "@/lib/errors";

// GET - List API keys
export async function GET() {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId, plan } = authResult;

  const rl = await checkGeneralRateLimit(userId);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }

  if (plan !== "studio") {
    return apiError(ErrorCode.FORBIDDEN, "API keys are only available on the Studio plan.", 403);
  }

  const keys = await listApiKeys(userId);
  return NextResponse.json({ keys });
}

// POST - Create new API key
export async function POST(request: NextRequest) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId, plan } = authResult;

  const rl2 = await checkGeneralRateLimit(userId);
  if (!rl2.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }

  if (plan !== "studio") {
    return apiError(ErrorCode.FORBIDDEN, "API keys are only available on the Studio plan.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "Invalid JSON body.", 400);
  }

  const { name } = body as { name?: string };
  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return apiError(ErrorCode.VALIDATION_ERROR, "Key name is required.", 400);
  }

  const result = await generateApiKey(userId, name.trim());
  return NextResponse.json({
    id: result.id,
    rawKey: result.rawKey, // Only returned once at creation time
    prefix: result.prefix,
    name: name.trim(),
  });
}

// DELETE - Revoke API key
export async function DELETE(request: NextRequest) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId, plan } = authResult;

  const rl3 = await checkGeneralRateLimit(userId);
  if (!rl3.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }

  if (plan !== "studio") {
    return apiError(ErrorCode.FORBIDDEN, "API keys are only available on the Studio plan.", 403);
  }

  const { searchParams } = new URL(request.url);
  const keyId = searchParams.get("id");

  if (!keyId) {
    return apiError(ErrorCode.VALIDATION_ERROR, "Key ID is required.", 400);
  }

  const revoked = await revokeApiKey(userId, keyId);
  if (!revoked) {
    return apiError(ErrorCode.VALIDATION_ERROR, "Key not found.", 404);
  }

  return NextResponse.json({ revoked: true });
}
