import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, isAdminError } from "@/lib/admin";
import { logAdminAction } from "@/lib/admin-audit";
import { db } from "@/lib/db";
import {
  users,
  creditBalances,
  creditTransactions,
  subscriptions,
  generations,
  generationResults,
} from "@/lib/db/schema";
import { eq, sql, count, inArray } from "drizzle-orm";
import { getPresignedUrls } from "@/lib/r2";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const adminResult = await requireAdmin();
  if (isAdminError(adminResult)) return adminResult;

  const { id } = await params;

  try {
    const [user, balance, subscription, recentGenerations, recentTransactions, totalGenCount] =
      await Promise.all([
        db.query.users.findFirst({
          where: eq(users.id, id),
        }),

        db.query.creditBalances.findFirst({
          where: eq(creditBalances.userId, id),
        }),

        db.query.subscriptions.findFirst({
          where: eq(subscriptions.userId, id),
        }),

        db.query.generations.findMany({
          where: eq(generations.userId, id),
          orderBy: (gen, { desc }) => [desc(gen.createdAt)],
          limit: 20,
        }),

        db.query.creditTransactions.findMany({
          where: eq(creditTransactions.userId, id),
          orderBy: (tx, { desc }) => [desc(tx.createdAt)],
          limit: 30,
        }),

        db
          .select({ count: count() })
          .from(generations)
          .where(eq(generations.userId, id)),
      ]);

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Fetch results (images) for recent generations
    const genIds = recentGenerations.map((g) => g.id);
    let results: { generationId: string; imageUrl: string | null; status: string }[] = [];
    if (genIds.length > 0) {
      results = await db
        .select({
          generationId: generationResults.generationId,
          imageUrl: generationResults.imageUrl,
          status: generationResults.status,
        })
        .from(generationResults)
        .where(inArray(generationResults.generationId, genIds));
    }

    // Presign all image URLs
    const allImageUrls = results
      .filter((r) => r.imageUrl && r.status === "succeeded")
      .map((r) => r.imageUrl!);
    const presignedMap = allImageUrls.length > 0
      ? await getPresignedUrls(allImageUrls)
      : new Map<string, string>();

    // Group results by generation
    const resultsByGen = new Map<string, string[]>();
    for (const r of results) {
      if (r.imageUrl && r.status === "succeeded") {
        const signed = presignedMap.get(r.imageUrl) || r.imageUrl;
        const existing = resultsByGen.get(r.generationId) || [];
        existing.push(signed);
        resultsByGen.set(r.generationId, existing);
      }
    }

    // Attach images and prompt to generations
    const generationsWithImages = recentGenerations.map((gen) => {
      let input = gen.input;
      // Handle case where JSONB is returned as a string
      if (typeof input === "string") {
        try { input = JSON.parse(input); } catch { input = null; }
      }
      const inputObj = input as Record<string, unknown> | null;

      // Build a descriptive summary from available input fields
      let description: string | null = null;
      if (inputObj) {
        const prompt = inputObj.prompt as string | undefined;
        const appName = inputObj.appName as string | undefined;
        const theme = inputObj.theme as string | undefined;
        const imageUrl = inputObj.imageUrl || inputObj.sourceImageUrl;

        if (prompt) {
          description = prompt;
        } else if (appName && theme) {
          description = `${appName} — ${theme} theme`;
        } else if (appName && imageUrl) {
          description = `Remix: ${appName}`;
        } else if (appName) {
          description = appName;
        } else if (theme) {
          const labels: Record<string, string> = {
            holiday: "Holiday", halloween: "Halloween", valentines: "Valentine's",
            summer: "Summer", newyear: "New Year", stpatricks: "St. Patrick's",
            easter: "Easter", backtoschool: "Back to School", thanksgiving: "Thanksgiving",
            worldcup: "World Cup", lunar: "Lunar New Year", blackfriday: "Black Friday",
            anniversary: "Anniversary",
          };
          description = `${labels[theme] || theme} theme`;
        } else if (imageUrl) {
          description = "Image remix";
        }
      }

      return {
        ...gen,
        input: undefined,
        images: resultsByGen.get(gen.id) || [],
        prompt: description,
      };
    });

    return NextResponse.json({
      user,
      balance: balance || null,
      subscription: subscription || null,
      recentGenerations: generationsWithImages,
      recentTransactions,
      totalGenerations: totalGenCount[0]?.count || 0,
    });
  } catch (error) {
    console.error("Admin user detail error:", error);
    return NextResponse.json(
      { error: "Failed to load user details" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const adminResult = await requireAdmin();
  if (isAdminError(adminResult)) return adminResult;

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { adjustment, reason, setCredits } = body as {
    adjustment?: number;
    reason?: string;
    setCredits?: { monthlyCredits?: number; monthlyUsed?: number; bonusCredits?: number };
  };

  if (!reason || typeof reason !== "string" || reason.trim().length === 0) {
    return NextResponse.json(
      { error: "reason is required" },
      { status: 400 }
    );
  }

  try {
    // Verify user exists
    const user = await db.query.users.findFirst({
      where: eq(users.id, id),
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // ── setCredits path: directly set credit fields ──
    if (setCredits !== undefined) {
      if (typeof setCredits !== "object" || setCredits === null) {
        return NextResponse.json(
          { error: "setCredits must be an object" },
          { status: 400 }
        );
      }

      const updates: Record<string, number> = {};

      if (setCredits.monthlyCredits !== undefined) {
        if (
          typeof setCredits.monthlyCredits !== "number" ||
          !Number.isInteger(setCredits.monthlyCredits) ||
          setCredits.monthlyCredits < 0 ||
          setCredits.monthlyCredits > 1000
        ) {
          return NextResponse.json(
            { error: "monthlyCredits must be a non-negative integer, max 1000" },
            { status: 400 }
          );
        }
        updates.monthlyCredits = setCredits.monthlyCredits;
      }

      if (setCredits.monthlyUsed !== undefined) {
        if (
          typeof setCredits.monthlyUsed !== "number" ||
          !Number.isInteger(setCredits.monthlyUsed) ||
          setCredits.monthlyUsed < 0 ||
          setCredits.monthlyUsed > 1000
        ) {
          return NextResponse.json(
            { error: "monthlyUsed must be a non-negative integer, max 1000" },
            { status: 400 }
          );
        }
        updates.monthlyUsed = setCredits.monthlyUsed;
      }

      if (setCredits.bonusCredits !== undefined) {
        if (
          typeof setCredits.bonusCredits !== "number" ||
          !Number.isInteger(setCredits.bonusCredits) ||
          setCredits.bonusCredits < 0 ||
          setCredits.bonusCredits > 5000
        ) {
          return NextResponse.json(
            { error: "bonusCredits must be a non-negative integer, max 5000" },
            { status: 400 }
          );
        }
        updates.bonusCredits = setCredits.bonusCredits;
      }

      if (Object.keys(updates).length === 0) {
        return NextResponse.json(
          { error: "setCredits must include at least one field to update" },
          { status: 400 }
        );
      }

      const result = await db
        .update(creditBalances)
        .set(updates)
        .where(eq(creditBalances.userId, id))
        .returning();

      if (result.length === 0) {
        return NextResponse.json(
          { error: "User has no credit balance" },
          { status: 404 }
        );
      }

      // Record credit transaction
      await db.insert(creditTransactions).values({
        userId: id,
        amount: 0,
        type: "topup",
        description: `Admin set: ${reason.trim()}`,
      });

      // Audit log
      await logAdminAction(
        adminResult.userId,
        adminResult.email,
        "set_credits",
        "user",
        id,
        { setCredits: updates, reason: reason.trim(), newBalance: result[0] }
      );

      return NextResponse.json({
        success: true,
        newBalance: result[0],
      });
    }

    // ── adjustment path: adjust bonus credits (existing behavior) ──
    if (typeof adjustment !== "number" || !Number.isInteger(adjustment)) {
      return NextResponse.json(
        { error: "adjustment must be an integer" },
        { status: 400 }
      );
    }

    if (Math.abs(adjustment) > 1000) {
      return NextResponse.json(
        { error: "adjustment must be between -1000 and 1000" },
        { status: 400 }
      );
    }

    // Adjust bonus credits (can't go below 0)
    const result = await db
      .update(creditBalances)
      .set({
        bonusCredits: sql`GREATEST(${creditBalances.bonusCredits} + ${adjustment}, 0)`,
      })
      .where(eq(creditBalances.userId, id))
      .returning();

    if (result.length === 0) {
      return NextResponse.json(
        { error: "User has no credit balance" },
        { status: 404 }
      );
    }

    // Record credit transaction
    await db.insert(creditTransactions).values({
      userId: id,
      amount: adjustment,
      type: adjustment > 0 ? "topup" : "generation",
      description: `Admin adjustment: ${reason.trim()}`,
    });

    // Audit log
    await logAdminAction(
      adminResult.userId,
      adminResult.email,
      "adjust_credits",
      "user",
      id,
      { adjustment, reason: reason.trim(), newBalance: result[0].bonusCredits }
    );

    return NextResponse.json({
      success: true,
      newBalance: result[0],
    });
  } catch (error) {
    console.error("Admin credit adjust error:", error);
    return NextResponse.json(
      { error: "Failed to adjust credits" },
      { status: 500 }
    );
  }
}
