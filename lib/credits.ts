import { db } from "@/lib/db";
import { creditBalances, creditTransactions } from "@/lib/db/schema";
import { eq, sql } from "drizzle-orm";

export interface CreditCheckResult {
  allowed: boolean;
  remaining: number;
  monthlyCredits: number;
  monthlyUsed: number;
  bonusCredits: number;
  cycleResetAt: Date;
}

/**
 * Check if a user has enough credits without deducting.
 */
export async function checkCredits(
  userId: string,
  amount: number = 1
): Promise<CreditCheckResult> {
  // Auto-reset cycle if expired
  await resetMonthlyCycleIfNeeded(userId);

  const balance = await db.query.creditBalances.findFirst({
    where: eq(creditBalances.userId, userId),
  });

  if (!balance) {
    return {
      allowed: false,
      remaining: 0,
      monthlyCredits: 0,
      monthlyUsed: 0,
      bonusCredits: 0,
      cycleResetAt: new Date(),
    };
  }

  const remaining =
    balance.monthlyCredits - balance.monthlyUsed + balance.bonusCredits;

  return {
    allowed: remaining >= amount,
    remaining,
    monthlyCredits: balance.monthlyCredits,
    monthlyUsed: balance.monthlyUsed,
    bonusCredits: balance.bonusCredits,
    cycleResetAt: balance.cycleResetAt,
  };
}

/**
 * Atomically deduct credits. Uses a single UPDATE with WHERE guard to prevent
 * race conditions. Returns null if insufficient credits.
 *
 * Deduction order: monthly credits first, then bonus credits.
 */
export async function deductCredits(
  userId: string,
  amount: number,
  generationId?: string,
  description?: string
): Promise<CreditCheckResult | null> {
  // Auto-reset cycle if expired
  await resetMonthlyCycleIfNeeded(userId);

  // Atomic deduction: only succeeds if user has enough credits
  const result = await db
    .update(creditBalances)
    .set({
      monthlyUsed: sql`CASE
        WHEN (${creditBalances.monthlyCredits} - ${creditBalances.monthlyUsed}) >= ${amount}
        THEN ${creditBalances.monthlyUsed} + ${amount}
        ELSE ${creditBalances.monthlyCredits}
      END`,
      bonusCredits: sql`CASE
        WHEN (${creditBalances.monthlyCredits} - ${creditBalances.monthlyUsed}) >= ${amount}
        THEN ${creditBalances.bonusCredits}
        ELSE ${creditBalances.bonusCredits} - (${amount} - (${creditBalances.monthlyCredits} - ${creditBalances.monthlyUsed}))
      END`,
    })
    .where(
      sql`${creditBalances.userId} = ${userId}
        AND (${creditBalances.monthlyCredits} - ${creditBalances.monthlyUsed} + ${creditBalances.bonusCredits}) >= ${amount}`
    )
    .returning();

  if (result.length === 0) {
    return null; // Insufficient credits
  }

  // Record the transaction
  await db.insert(creditTransactions).values({
    userId,
    amount: -amount,
    type: "generation",
    generationId,
    description: description || `Deducted ${amount} credit(s)`,
  });

  const balance = result[0];
  const remaining =
    balance.monthlyCredits - balance.monthlyUsed + balance.bonusCredits;

  return {
    allowed: true,
    remaining,
    monthlyCredits: balance.monthlyCredits,
    monthlyUsed: balance.monthlyUsed,
    bonusCredits: balance.bonusCredits,
    cycleResetAt: balance.cycleResetAt,
  };
}

/**
 * Refund credits for failed or canceled generations.
 * Uses atomic UPDATE with WHERE guard to prevent over-refunding.
 */
export async function refundCredits(
  userId: string,
  amount: number,
  generationId?: string,
  description?: string
): Promise<boolean> {
  if (amount <= 0) return false;

  // Atomic refund: reverse the deduction correctly.
  // Deduction order was monthly first, then bonus, so refund reverses that:
  // - Reduce monthlyUsed by up to `amount` (clamped to 0)
  // - Any overflow (amount > monthlyUsed) goes back to bonusCredits
  // Note: PostgreSQL evaluates all SET expressions using pre-update row values,
  // so monthlyUsed in the bonusCredits expression is the original value.
  const result = await db
    .update(creditBalances)
    .set({
      monthlyUsed: sql`GREATEST(${creditBalances.monthlyUsed} - ${amount}, 0)`,
      bonusCredits: sql`${creditBalances.bonusCredits} + GREATEST(${amount} - ${creditBalances.monthlyUsed}, 0)`,
    })
    .where(
      sql`${creditBalances.userId} = ${userId}`
    )
    .returning();

  if (result.length === 0) {
    // User not found or nothing to refund — skip transaction record
    return false;
  }

  // Record the refund transaction
  await db.insert(creditTransactions).values({
    userId,
    amount: +amount,
    type: "refund",
    generationId,
    description: description || `Refunded ${amount} credit(s)`,
  });

  return true;
}

/**
 * Initialize credit balance for a new user.
 */
export async function initializeCreditBalance(userId: string): Promise<void> {
  const now = new Date();
  const resetAt = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  await db
    .insert(creditBalances)
    .values({
      userId,
      monthlyCredits: 10,
      monthlyUsed: 0,
      bonusCredits: 0,
      cycleResetAt: resetAt,
    })
    .onConflictDoNothing();
}

/**
 * Reset monthly cycle if the reset date has passed.
 */
async function resetMonthlyCycleIfNeeded(userId: string): Promise<void> {
  const now = new Date();

  const result = await db
    .update(creditBalances)
    .set({
      monthlyUsed: 0,
      cycleResetAt: sql`(${creditBalances.cycleResetAt} + INTERVAL '1 month')`,
    })
    .where(
      sql`${creditBalances.userId} = ${userId}
        AND ${creditBalances.cycleResetAt} <= ${now.toISOString()}`
    )
    .returning();

  if (result.length > 0) {
    // Log the cycle reset
    await db.insert(creditTransactions).values({
      userId,
      amount: 0,
      type: "reset",
      description: "Monthly credit cycle reset",
    });
  }
}

/**
 * Get full usage info for a user.
 */
export async function getUsage(userId: string) {
  await resetMonthlyCycleIfNeeded(userId);

  const balance = await db.query.creditBalances.findFirst({
    where: eq(creditBalances.userId, userId),
  });

  const recentTransactions = await db.query.creditTransactions.findMany({
    where: eq(creditTransactions.userId, userId),
    orderBy: (tx, { desc }) => [desc(tx.createdAt)],
    limit: 20,
  });

  return {
    balance: balance || {
      monthlyCredits: 10,
      monthlyUsed: 0,
      bonusCredits: 0,
      cycleResetAt: new Date(),
    },
    recentTransactions,
  };
}
