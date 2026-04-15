import { NextResponse } from "next/server";
import { requireAdmin, isAdminError } from "@/lib/admin";
import { db } from "@/lib/db";
import {
  users,
  subscriptions,
  generations,
  generationResults,
  creditBalances,
  creditTransactions,
} from "@/lib/db/schema";
import { eq, sql, and, gte, count } from "drizzle-orm";
import { estimateCost } from "@/lib/cost-config";

export async function GET() {
  const adminResult = await requireAdmin();
  if (isAdminError(adminResult)) return adminResult;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const weekAgo = new Date(now.getTime() - 7 * 86400000);
  const monthAgo = new Date(now.getTime() - 30 * 86400000);

  try {
    const [
      totalUsersResult,
      usersByPlan,
      newUsersToday,
      newUsersWeek,
      newUsersMonth,
      activeUsers7d,
      activeSubscriptions,
      genCountToday,
      genCountWeek,
      genCountMonth,
      genByMode,
      genByStatus,
      resultsByResolution,
      creditStats,
      topUsersByCost,
    ] = await Promise.all([
      // Total users
      db.select({ count: count() }).from(users),

      // Users by plan
      db
        .select({ plan: users.plan, count: count() })
        .from(users)
        .groupBy(users.plan),

      // New users today
      db
        .select({ count: count() })
        .from(users)
        .where(gte(users.createdAt, todayStart)),

      // New users this week
      db
        .select({ count: count() })
        .from(users)
        .where(gte(users.createdAt, weekAgo)),

      // New users this month
      db
        .select({ count: count() })
        .from(users)
        .where(gte(users.createdAt, monthAgo)),

      // Active users (7d) — users with generations in last 7 days
      db
        .select({ count: sql<number>`COUNT(DISTINCT ${generations.userId})` })
        .from(generations)
        .where(gte(generations.createdAt, weekAgo)),

      // Active subscriptions by plan
      db
        .select({
          plan: subscriptions.plan,
          billingInterval: subscriptions.billingInterval,
          count: count(),
        })
        .from(subscriptions)
        .where(eq(subscriptions.status, "active"))
        .groupBy(subscriptions.plan, subscriptions.billingInterval),

      // Generation counts - today
      db
        .select({ count: count() })
        .from(generations)
        .where(gte(generations.createdAt, todayStart)),

      // Generation counts - week
      db
        .select({ count: count() })
        .from(generations)
        .where(gte(generations.createdAt, weekAgo)),

      // Generation counts - month
      db
        .select({ count: count() })
        .from(generations)
        .where(gte(generations.createdAt, monthAgo)),

      // Generations by mode
      db
        .select({ mode: generations.mode, count: count() })
        .from(generations)
        .where(gte(generations.createdAt, monthAgo))
        .groupBy(generations.mode),

      // Generations by status
      db
        .select({ status: generations.status, count: count() })
        .from(generations)
        .where(gte(generations.createdAt, monthAgo))
        .groupBy(generations.status),

      // Results by resolution (last 30 days)
      db
        .select({
          resolution: generationResults.resolution,
          count: count(),
        })
        .from(generationResults)
        .innerJoin(generations, eq(generationResults.generationId, generations.id))
        .where(
          and(
            gte(generations.createdAt, monthAgo),
            eq(generationResults.status, "succeeded")
          )
        )
        .groupBy(generationResults.resolution),

      // Credit economy stats
      db
        .select({
          totalIssued: sql<number>`COALESCE(SUM(CASE WHEN ${creditTransactions.amount} > 0 THEN ${creditTransactions.amount} ELSE 0 END), 0)`,
          totalConsumed: sql<number>`COALESCE(SUM(CASE WHEN ${creditTransactions.amount} < 0 THEN ABS(${creditTransactions.amount}) ELSE 0 END), 0)`,
          totalRefunded: sql<number>`COALESCE(SUM(CASE WHEN ${creditTransactions.type} = 'refund' THEN ${creditTransactions.amount} ELSE 0 END), 0)`,
        })
        .from(creditTransactions)
        .where(gte(creditTransactions.createdAt, monthAgo)),

      // Top 10 users by cost (last 30 days)
      db
        .select({
          userId: generations.userId,
          email: users.email,
          name: users.name,
          genCount: count(),
        })
        .from(generations)
        .innerJoin(users, eq(generations.userId, users.id))
        .where(gte(generations.createdAt, monthAgo))
        .groupBy(generations.userId, users.email, users.name)
        .orderBy(sql`COUNT(*) DESC`)
        .limit(10),
    ]);

    // Calculate MRR
    let mrr = 0;
    for (const sub of activeSubscriptions) {
      if (sub.plan === "pro") {
        mrr += sub.billingInterval === "yearly" ? (190 / 12) * sub.count : 19 * sub.count;
      } else if (sub.plan === "studio") {
        mrr += sub.billingInterval === "yearly" ? (390 / 12) * sub.count : 39 * sub.count;
      }
    }

    // Calculate conversion rate
    const total = totalUsersResult[0]?.count || 0;
    const paidUsers = usersByPlan
      .filter((u) => u.plan !== "free")
      .reduce((sum, u) => sum + u.count, 0);
    const conversionRate = total > 0 ? ((paidUsers / total) * 100).toFixed(1) : "0";

    // Calculate estimated cost
    const resByRes: Record<string, number> = {};
    for (const r of resultsByResolution) {
      resByRes[r.resolution] = r.count;
    }
    const estimatedCost = estimateCost(resByRes);

    // Success rate
    const totalGensMonth = genByStatus.reduce((sum, s) => sum + s.count, 0);
    const succeededGens = genByStatus.find((s) => s.status === "succeeded")?.count || 0;
    const successRate = totalGensMonth > 0
      ? ((succeededGens / totalGensMonth) * 100).toFixed(1)
      : "0";

    return NextResponse.json({
      users: {
        total,
        byPlan: Object.fromEntries(usersByPlan.map((u) => [u.plan, u.count])),
        newToday: newUsersToday[0]?.count || 0,
        newWeek: newUsersWeek[0]?.count || 0,
        newMonth: newUsersMonth[0]?.count || 0,
        active7d: activeUsers7d[0]?.count || 0,
        paid: paidUsers,
        conversionRate: parseFloat(conversionRate),
      },
      revenue: {
        mrr: Math.round(mrr * 100) / 100,
        activeSubscriptions: activeSubscriptions.map((s) => ({
          plan: s.plan,
          interval: s.billingInterval,
          count: s.count,
        })),
      },
      generations: {
        today: genCountToday[0]?.count || 0,
        week: genCountWeek[0]?.count || 0,
        month: genCountMonth[0]?.count || 0,
        byMode: Object.fromEntries(genByMode.map((g) => [g.mode, g.count])),
        byStatus: Object.fromEntries(genByStatus.map((g) => [g.status, g.count])),
        successRate: parseFloat(successRate),
      },
      cost: {
        estimated30d: Math.round(estimatedCost * 100) / 100,
        byResolution: resByRes,
        margin: mrr > 0
          ? Math.round(((mrr - estimatedCost) / mrr) * 100 * 10) / 10
          : 0,
      },
      credits: {
        totalIssued: creditStats[0]?.totalIssued || 0,
        totalConsumed: creditStats[0]?.totalConsumed || 0,
        totalRefunded: creditStats[0]?.totalRefunded || 0,
        utilizationRate:
          (creditStats[0]?.totalIssued || 0) > 0
            ? Math.round(
                ((creditStats[0]?.totalConsumed || 0) /
                  (creditStats[0]?.totalIssued || 0)) *
                  100 *
                  10
              ) / 10
            : 0,
      },
      topUsers: topUsersByCost,
    });
  } catch (error) {
    console.error("Admin stats error:", error);
    return NextResponse.json(
      { error: "Failed to load stats" },
      { status: 500 }
    );
  }
}
