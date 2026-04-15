import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { switchSubscriptionInterval } from "@/lib/stripe";
import { db } from "@/lib/db";
import { subscriptions } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { apiError, ErrorCode } from "@/lib/errors";

export async function POST(request: NextRequest) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  let body: { interval?: "monthly" | "yearly" };
  try {
    body = await request.json();
  } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "Invalid JSON body.", 400);
  }

  const { interval } = body;
  if (!interval || !["monthly", "yearly"].includes(interval)) {
    return apiError(ErrorCode.VALIDATION_ERROR, "interval must be 'monthly' or 'yearly'.", 400);
  }

  const sub = await db.query.subscriptions.findFirst({
    where: eq(subscriptions.userId, userId),
  });

  if (!sub?.stripeSubscriptionId) {
    return apiError(ErrorCode.VALIDATION_ERROR, "No active subscription found.", 400);
  }

  if (sub.billingInterval === interval) {
    return apiError(ErrorCode.VALIDATION_ERROR, `Already on ${interval} billing.`, 400);
  }

  if (sub.plan !== "pro" && sub.plan !== "studio") {
    return apiError(ErrorCode.VALIDATION_ERROR, "Cannot switch interval on free plan.", 400);
  }

  try {
    await switchSubscriptionInterval(sub.stripeSubscriptionId, sub.plan, interval);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Switch interval error:", error);
    return apiError(ErrorCode.INTERNAL_ERROR, "Failed to switch billing interval.", 500);
  }
}
