import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import { subscriptions } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { apiError, ErrorCode } from "@/lib/errors";

export async function POST(request: NextRequest) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  let body: { action?: string } = {};
  try {
    body = await request.json();
  } catch {
    // No body = default cancel action
  }

  const sub = await db.query.subscriptions.findFirst({
    where: eq(subscriptions.userId, userId),
  });

  if (!sub?.stripeSubscriptionId) {
    return apiError(ErrorCode.VALIDATION_ERROR, "No active subscription found.", 400);
  }

  try {
    if (body.action === "reactivate") {
      // Undo cancel_at_period_end — user keeps their plan
      await stripe.subscriptions.update(sub.stripeSubscriptionId, {
        cancel_at_period_end: false,
      });
    } else {
      // Cancel at period end — user keeps access until period ends
      await stripe.subscriptions.update(sub.stripeSubscriptionId, {
        cancel_at_period_end: true,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Subscription update error:", error);
    return apiError(ErrorCode.INTERNAL_ERROR, "Failed to update subscription.", 500);
  }
}
