import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkGeneralRateLimit } from "@/lib/rate-limit-redis";
import { getOrCreateCustomer, createCheckoutSession, createTopupCheckoutSession, type TopupTier } from "@/lib/stripe";
import { db } from "@/lib/db";
import { users, subscriptions } from "@/lib/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { apiError, ErrorCode } from "@/lib/errors";

export async function POST(request: NextRequest) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  const rl = await checkGeneralRateLimit(userId);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "Invalid JSON body.", 400);
  }

  const { type, plan, interval, tier } = body as {
    type: "subscription" | "topup";
    plan?: "pro" | "studio";
    interval?: "monthly" | "yearly";
    tier?: TopupTier;
  };

  // Get user details for Stripe
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });

  if (!user) {
    return apiError(ErrorCode.UNAUTHORIZED, "User not found.", 401);
  }

  const customerId = await getOrCreateCustomer(
    userId,
    user.email,
    user.name || undefined
  );

  const returnUrl = process.env.NEXTAUTH_URL || request.nextUrl.origin;

  try {
    let url: string;

    if (type === "topup") {
      const validTiers: TopupTier[] = ["topup_25", "topup_60", "topup_150"];
      const topupTier = tier && validTiers.includes(tier) ? tier : "topup_25";
      url = await createTopupCheckoutSession(customerId, userId, returnUrl, topupTier);
    } else {
      if (!plan || !interval) {
        return apiError(
          ErrorCode.VALIDATION_ERROR,
          "plan and interval are required for subscription checkout.",
          400
        );
      }

      // Guard against duplicate subscriptions
      const existingSub = await db.query.subscriptions.findFirst({
        where: and(
          eq(subscriptions.userId, userId),
          inArray(subscriptions.status, ["active", "trialing", "past_due"])
        ),
      });
      if (existingSub) {
        return apiError(
          ErrorCode.VALIDATION_ERROR,
          "You already have an active subscription. Use the billing portal to manage your plan.",
          409
        );
      }

      url = await createCheckoutSession(
        customerId,
        plan,
        interval,
        userId,
        returnUrl
      );
    }

    return NextResponse.json({ url });
  } catch (error) {
    console.error("Stripe checkout error:", error);
    return apiError(ErrorCode.INTERNAL_ERROR, "Failed to create checkout session.", 500);
  }
}
