import { NextRequest, NextResponse } from "next/server";
import { pollPrediction } from "@/lib/replicate";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkPollRateLimit } from "@/lib/rate-limit-redis";
import { apiError, ErrorCode } from "@/lib/errors";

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
    const result = await pollPrediction(id);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Poll error:", error);
    return NextResponse.json(
      { error: "Failed to poll prediction" },
      { status: 500 }
    );
  }
}
