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

  // Get user email for Stripe customer lookup fallback
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });

  if (!user) {
    return apiError(ErrorCode.VALIDATION_ERROR, "User not found.", 404);
  }

  try {
    // 1. Find Stripe customer — try DB first, then fall back to Stripe search by email
    const sub = await db.query.subscriptions.findFirst({
      where: eq(subscriptions.userId, userId),
    });

    let stripeCustomerId = sub?.stripeCustomerId || null;

    if (!stripeCustomerId) {
      // DB has no record — search Stripe by email as fallback
      const customers = await stripe.customers.list({ email: user.email, limit: 1 });
      if (customers.data.length > 0) {
        stripeCustomerId = customers.data[0].id;
      }
    }

    // 2. Cancel ALL active subscriptions for this customer in Stripe
    if (stripeCustomerId) {
      try {
        const stripeSubs = await stripe.subscriptions.list({
          customer: stripeCustomerId,
          status: "active",
        });
        for (const s of stripeSubs.data) {
          await stripe.subscriptions.cancel(s.id).catch(() => {});
        }
        // Also cancel any past_due subs
        const pastDueSubs = await stripe.subscriptions.list({
          customer: stripeCustomerId,
          status: "past_due",
        });
        for (const s of pastDueSubs.data) {
          await stripe.subscriptions.cancel(s.id).catch(() => {});
        }
      } catch {
        // Stripe API issue — continue with deletion
      }
    }

    // 3. Delete Stripe customer (removes payment methods, invoices)
    if (stripeCustomerId) {
      try {
        await stripe.customers.del(stripeCustomerId);
      } catch {
        // Customer may already be deleted — continue
      }
    }

    // 4. Collect all R2 image keys for user's generations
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

      // 5. Delete R2 images (best-effort, don't block account deletion)
      const deletePromises = allResults
        .filter((r) => r.imageUrl && extractR2Key(r.imageUrl))
        .map((r) => deleteImage(r.imageUrl!).catch(() => {}));

      await Promise.all(deletePromises);
    }

    // 6. Delete user from DB — cascades all related data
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
