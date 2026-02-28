import { NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { apiError, ErrorCode } from "@/lib/errors";
import { db } from "@/lib/db";
import {
  users,
  subscriptions,
  generations,
  generationResults,
} from "@/lib/db/schema";
import { eq, inArray } from "drizzle-orm";
import { stripe } from "@/lib/stripe";
import { deleteImage, extractR2Key } from "@/lib/r2";

export async function POST(request: Request) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;
  const { userId } = authResult;

  // Require explicit confirmation
  let body: { confirm?: string };
  try {
    body = await request.json();
  } catch {
    return apiError(ErrorCode.VALIDATION_ERROR, "Invalid request body.", 400);
  }

  if (body.confirm !== "DELETE") {
    return apiError(
      ErrorCode.VALIDATION_ERROR,
      'You must send { "confirm": "DELETE" } to delete your account.',
      400
    );
  }

  try {
    // 1. Cancel Stripe subscription if active
    const sub = await db.query.subscriptions.findFirst({
      where: eq(subscriptions.userId, userId),
    });

    if (sub?.stripeSubscriptionId && sub.status === "active") {
      try {
        await stripe.subscriptions.cancel(sub.stripeSubscriptionId);
      } catch {
        // Subscription may already be canceled — continue
      }
    }

    // 2. Delete Stripe customer if exists
    if (sub?.stripeCustomerId) {
      try {
        await stripe.customers.del(sub.stripeCustomerId);
      } catch {
        // Customer may already be deleted — continue
      }
    }

    // 3. Collect all R2 image keys for user's generations
    const userGenerations = await db
      .select({ id: generations.id })
      .from(generations)
      .where(eq(generations.userId, userId));

    if (userGenerations.length > 0) {
      const genIds = userGenerations.map((g) => g.id);

      // Fetch all results with image URLs in batches
      const allResults = await db
        .select({ imageUrl: generationResults.imageUrl })
        .from(generationResults)
        .where(inArray(generationResults.generationId, genIds));

      // 4. Delete R2 images (best-effort, don't block account deletion)
      const deletePromises = allResults
        .filter((r) => r.imageUrl && extractR2Key(r.imageUrl))
        .map((r) => deleteImage(r.imageUrl!).catch(() => {}));

      await Promise.all(deletePromises);
    }

    // 5. Delete user from DB — cascades all related data
    await db.delete(users).where(eq(users.id, userId));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Account deletion failed:", error);
    return apiError(
      ErrorCode.INTERNAL_ERROR,
      "Account deletion failed. Please try again or contact support.",
      500
    );
  }
}
