import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkGeneralRateLimit } from "@/lib/rate-limit-redis";
import { createPortalSession } from "@/lib/stripe";
import { db } from "@/lib/db";
import { subscriptions } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { apiError, ErrorCode } from "@/lib/errors";

export async function POST(request: NextRequest) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  const rl = await checkGeneralRateLimit(userId);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }

  const sub = await db.query.subscriptions.findFirst({
    where: eq(subscriptions.userId, userId),
  });

  if (!sub?.stripeCustomerId) {
    return apiError(
      ErrorCode.VALIDATION_ERROR,
      "No active subscription found. Please upgrade first.",
      400
    );
  }

  const returnUrl = process.env.NEXTAUTH_URL || request.nextUrl.origin;

  try {
    const url = await createPortalSession(sub.stripeCustomerId, returnUrl);
    return NextResponse.json({ url });
  } catch (error) {
    console.error("Stripe portal error:", error);
    return apiError(ErrorCode.INTERNAL_ERROR, "Failed to create portal session.", 500);
  }
}
