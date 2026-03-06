import { NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { getUsage } from "@/lib/credits";
import { checkGeneralRateLimit } from "@/lib/rate-limit-redis";
import { isGenerationBlocked } from "@/lib/killswitch";
import { apiError, ErrorCode } from "@/lib/errors";
import { db } from "@/lib/db";
import { users, subscriptions, generations } from "@/lib/db/schema";
import { eq, desc } from "drizzle-orm";

export async function GET() {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  const rl = await checkGeneralRateLimit(userId);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many requests.", 429);
  }

  const plan = authResult.plan;
  const [user, subscription, usage, recentGenerations, killCheck] = await Promise.all([
    db.query.users.findFirst({ where: eq(users.id, userId) }),
    db.query.subscriptions.findFirst({ where: eq(subscriptions.userId, userId) }),
    getUsage(userId),
    db.query.generations.findMany({
      where: eq(generations.userId, userId),
      orderBy: [desc(generations.createdAt)],
      limit: 10,
    }),
    isGenerationBlocked(plan),
  ]);

  return NextResponse.json({
    plan: user?.plan || "free",
    subscription: subscription
      ? {
          status: subscription.status,
          billingInterval: subscription.billingInterval,
          currentPeriodEnd: subscription.currentPeriodEnd,
        }
      : null,
    credits: {
      monthlyCredits: usage.balance.monthlyCredits,
      monthlyUsed: usage.balance.monthlyUsed,
      bonusCredits: usage.balance.bonusCredits,
      remaining:
        usage.balance.monthlyCredits -
        usage.balance.monthlyUsed +
        usage.balance.bonusCredits,
      cycleResetAt: usage.balance.cycleResetAt,
    },
    recentTransactions: usage.recentTransactions.slice(0, 10),
    recentGenerations: recentGenerations.map((g) => ({
      id: g.id,
      mode: g.mode,
      label: g.label,
      creditsCost: g.creditsCost,
      createdAt: g.createdAt,
    })),
    generationDisabled: killCheck.blocked ? killCheck.reason : null,
  });
}
