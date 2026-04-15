import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, isAdminError } from "@/lib/admin";
import { db } from "@/lib/db";
import { users, creditBalances } from "@/lib/db/schema";
import { eq, ilike, or, sql, count } from "drizzle-orm";

export async function GET(request: NextRequest) {
  const adminResult = await requireAdmin();
  if (isAdminError(adminResult)) return adminResult;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") || "";
  const plan = searchParams.get("plan") || "";
  const limit = Math.min(parseInt(searchParams.get("limit") || "50"), 100);
  const offset = parseInt(searchParams.get("offset") || "0");

  try {
    const conditions = [];

    if (search) {
      conditions.push(
        or(
          ilike(users.email, `%${search}%`),
          ilike(users.name, `%${search}%`)
        )
      );
    }

    if (plan && ["free", "pro", "studio"].includes(plan)) {
      conditions.push(eq(users.plan, plan as "free" | "pro" | "studio"));
    }

    const where = conditions.length > 0
      ? sql`${sql.join(conditions.map((c) => sql`(${c})`), sql` AND `)}`
      : undefined;

    const [userList, totalResult] = await Promise.all([
      db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          image: users.image,
          plan: users.plan,
          createdAt: users.createdAt,
          monthlyCredits: creditBalances.monthlyCredits,
          monthlyUsed: creditBalances.monthlyUsed,
          bonusCredits: creditBalances.bonusCredits,
        })
        .from(users)
        .leftJoin(creditBalances, eq(users.id, creditBalances.userId))
        .where(where)
        .orderBy(sql`${users.createdAt} DESC`)
        .limit(limit)
        .offset(offset),

      db
        .select({ count: count() })
        .from(users)
        .where(where),
    ]);

    return NextResponse.json({
      users: userList,
      total: totalResult[0]?.count || 0,
      limit,
      offset,
    });
  } catch (error) {
    console.error("Admin users error:", error);
    return NextResponse.json(
      { error: "Failed to load users" },
      { status: 500 }
    );
  }
}
