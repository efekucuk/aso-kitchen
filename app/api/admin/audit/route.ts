import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, isAdminError } from "@/lib/admin";
import { db } from "@/lib/db";
import { adminAuditLog } from "@/lib/db/schema";
import { sql, count } from "drizzle-orm";

export async function GET(request: NextRequest) {
  const adminResult = await requireAdmin();
  if (isAdminError(adminResult)) return adminResult;

  const { searchParams } = new URL(request.url);
  const limit = Math.min(parseInt(searchParams.get("limit") || "50"), 100);
  const offset = parseInt(searchParams.get("offset") || "0");

  try {
    const [logs, totalResult] = await Promise.all([
      db
        .select()
        .from(adminAuditLog)
        .orderBy(sql`${adminAuditLog.createdAt} DESC`)
        .limit(limit)
        .offset(offset),

      db.select({ count: count() }).from(adminAuditLog),
    ]);

    return NextResponse.json({
      logs,
      total: totalResult[0]?.count || 0,
      limit,
      offset,
    });
  } catch (error) {
    console.error("Admin audit log error:", error);
    return NextResponse.json(
      { error: "Failed to load audit log" },
      { status: 500 }
    );
  }
}
