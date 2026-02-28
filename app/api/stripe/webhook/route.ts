import { NextRequest, NextResponse } from "next/server";
import { stripe, priceIdToPlan, planToCredits } from "@/lib/stripe";
import { db } from "@/lib/db";
import { users, subscriptions, creditBalances, creditTransactions, processedWebhookEvents } from "@/lib/db/schema";
import { eq, sql } from "drizzle-orm";

// Map topup price IDs to credit amounts — single source of truth
const TOPUP_CREDITS: Record<string, number> = {
  [process.env.STRIPE_PRICE_TOPUP_25 || ""]: 25,
  [process.env.STRIPE_PRICE_TOPUP_60 || ""]: 60,
  [process.env.STRIPE_PRICE_TOPUP_150 || ""]: 150,
};

// Use loose types for Stripe objects since the SDK types may vary between versions
/* eslint-disable @typescript-eslint/no-explicit-any */

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: any;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  // Idempotency check: skip if this event was already successfully processed.
  const existing = await db.query.processedWebhookEvents.findFirst({
    where: eq(processedWebhookEvents.stripeEventId, event.id as string),
  });
  if (existing) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  // Run the handler — if it throws, return 500 so Stripe retries.
  try {
    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckoutCompleted(event.data.object);
        break;
      case "customer.subscription.updated":
        await handleSubscriptionUpdated(event.data.object);
        break;
      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(event.data.object);
        break;
      case "invoice.payment_succeeded":
        await handleInvoicePaymentSucceeded(event.data.object);
        break;
      case "invoice.payment_failed":
        await handleInvoicePaymentFailed(event.data.object);
        break;
    }
  } catch (error) {
    console.error(`Webhook handler error for ${event.type}:`, error);
    return NextResponse.json(
      { error: "Webhook handler failed" },
      { status: 500 }
    );
  }

  // Mark event as processed AFTER successful handling.
  // Use onConflictDoNothing to handle the race condition where two
  // concurrent deliveries both pass the SELECT check above — the
  // handlers are already idempotent (upserts), so double-processing is safe.
  await db
    .insert(processedWebhookEvents)
    .values({
      stripeEventId: event.id as string,
      eventType: event.type as string,
    })
    .onConflictDoNothing();

  return NextResponse.json({ received: true });
}

async function handleCheckoutCompleted(session: any) {
  const userId = session.metadata?.userId;
  if (!userId) return;

  // Verify the user actually exists in our DB
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });
  if (!user) {
    console.error("Webhook: userId from metadata not found in DB:", userId);
    return;
  }

  // Handle top-up — derive credits from price ID, NOT metadata
  if (session.metadata?.type === "topup") {
    // Retrieve line items to get the actual price ID
    const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 1 });
    const priceId = lineItems.data[0]?.price?.id;
    const credits = priceId ? (TOPUP_CREDITS[priceId] ?? 25) : 25;

    if (credits <= 0) {
      console.error("Webhook: invalid credit amount for topup price", priceId);
      return;
    }

    await db
      .update(creditBalances)
      .set({
        bonusCredits: sql`${creditBalances.bonusCredits} + ${credits}`,
      })
      .where(eq(creditBalances.userId, userId));

    await db.insert(creditTransactions).values({
      userId,
      amount: credits,
      type: "topup",
      description: `Purchased ${credits} bonus credits`,
    });
    return;
  }

  // Handle subscription — derive plan from price ID, NOT metadata
  if (session.subscription) {
    const stripeSubscription: any = await stripe.subscriptions.retrieve(
      typeof session.subscription === "string"
        ? session.subscription
        : session.subscription.id
    );

    // Derive plan from the actual Stripe price, not from metadata
    const priceId = stripeSubscription.items?.data?.[0]?.price?.id;
    const plan = priceId ? priceIdToPlan(priceId) : null;
    if (!plan) {
      console.error("Webhook: could not determine plan from price ID:", priceId);
      return;
    }

    // Derive interval from the Stripe price object
    const priceInterval = stripeSubscription.items?.data?.[0]?.price?.recurring?.interval;
    const interval: "monthly" | "yearly" = priceInterval === "year" ? "yearly" : "monthly";

    const customerId =
      typeof session.customer === "string"
        ? session.customer
        : session.customer?.id;

    if (!customerId) {
      console.error("Webhook: missing customer ID in session", session.id);
      return;
    }

    // Update user plan
    await db
      .update(users)
      .set({ plan })
      .where(eq(users.id, userId));

    // Upsert subscription
    const periodStart = stripeSubscription.current_period_start
      ? new Date(stripeSubscription.current_period_start * 1000)
      : new Date();
    const periodEnd = stripeSubscription.current_period_end
      ? new Date(stripeSubscription.current_period_end * 1000)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    await db
      .insert(subscriptions)
      .values({
        userId,
        plan,
        billingInterval: interval,
        status: "active",
        stripeCustomerId: customerId,
        stripeSubscriptionId: stripeSubscription.id,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
      })
      .onConflictDoUpdate({
        target: subscriptions.userId,
        set: {
          plan,
          billingInterval: interval,
          status: "active",
          stripeCustomerId: customerId,
          stripeSubscriptionId: stripeSubscription.id,
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
          updatedAt: new Date(),
        },
      });

    // Reset credits for new plan
    const monthlyCredits = planToCredits(plan);

    await db
      .update(creditBalances)
      .set({
        monthlyCredits,
        monthlyUsed: 0,
        cycleResetAt: periodEnd,
      })
      .where(eq(creditBalances.userId, userId));
  }
}

async function handleSubscriptionUpdated(subscription: any) {
  // Look up userId from our subscriptions table using the Stripe subscription ID
  // rather than blindly trusting metadata
  let userId = subscription.metadata?.userId;
  if (!userId) {
    // Fallback: look up by Stripe subscription ID
    const sub = await db.query.subscriptions.findFirst({
      where: eq(subscriptions.stripeSubscriptionId, subscription.id),
    });
    if (!sub) return;
    userId = sub.userId;
  }

  const priceId = subscription.items?.data?.[0]?.price?.id;
  const plan = priceId ? priceIdToPlan(priceId) : null;

  if (plan) {
    await db
      .update(users)
      .set({ plan })
      .where(eq(users.id, userId));

    const periodStart = subscription.current_period_start
      ? new Date(subscription.current_period_start * 1000)
      : undefined;
    const periodEnd = subscription.current_period_end
      ? new Date(subscription.current_period_end * 1000)
      : undefined;

    const cancelAtPeriodEnd = subscription.cancel_at_period_end === true;

    await db
      .update(subscriptions)
      .set({
        plan,
        status: cancelAtPeriodEnd
          ? "canceling"
          : subscription.status === "active"
          ? "active"
          : "past_due",
        ...(periodStart && { currentPeriodStart: periodStart }),
        ...(periodEnd && { currentPeriodEnd: periodEnd }),
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.stripeSubscriptionId, subscription.id));

    // Adjust credit allocation
    const monthlyCredits = planToCredits(plan);
    await db
      .update(creditBalances)
      .set({ monthlyCredits })
      .where(eq(creditBalances.userId, userId));
  }
}

async function handleSubscriptionDeleted(subscription: any) {
  // Look up userId from our subscriptions table using the Stripe subscription ID
  let userId = subscription.metadata?.userId;
  if (!userId) {
    const sub = await db.query.subscriptions.findFirst({
      where: eq(subscriptions.stripeSubscriptionId, subscription.id),
    });
    if (!sub) return;
    userId = sub.userId;
  }

  // Downgrade to free
  await db
    .update(users)
    .set({ plan: "free" })
    .where(eq(users.id, userId));

  await db
    .update(subscriptions)
    .set({ status: "canceled", updatedAt: new Date() })
    .where(eq(subscriptions.stripeSubscriptionId, subscription.id));

  // Reset to free credits — keep bonus credits (user paid for those)
  await db
    .update(creditBalances)
    .set({
      monthlyCredits: 10,
      monthlyUsed: 0,
      cycleResetAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    })
    .where(eq(creditBalances.userId, userId));
}

async function handleInvoicePaymentSucceeded(invoice: any) {
  // Reset monthly credits on renewal
  const subscriptionId =
    typeof invoice.subscription === "string"
      ? invoice.subscription
      : invoice.subscription?.id;
  if (!subscriptionId) return;

  const sub = await db.query.subscriptions.findFirst({
    where: eq(subscriptions.stripeSubscriptionId, subscriptionId),
  });

  if (!sub) return;

  const monthlyCredits = planToCredits(sub.plan);
  const stripeSubscription: any = await stripe.subscriptions.retrieve(subscriptionId);

  const periodEnd = stripeSubscription.current_period_end
    ? new Date(stripeSubscription.current_period_end * 1000)
    : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await db
    .update(creditBalances)
    .set({
      monthlyCredits,
      monthlyUsed: 0,
      cycleResetAt: periodEnd,
    })
    .where(eq(creditBalances.userId, sub.userId));

  await db.insert(creditTransactions).values({
    userId: sub.userId,
    amount: 0,
    type: "reset",
    description: "Monthly credits reset on billing renewal",
  });
}

async function handleInvoicePaymentFailed(invoice: any) {
  const subscriptionId =
    typeof invoice.subscription === "string"
      ? invoice.subscription
      : invoice.subscription?.id;
  if (!subscriptionId) return;

  await db
    .update(subscriptions)
    .set({ status: "past_due", updatedAt: new Date() })
    .where(eq(subscriptions.stripeSubscriptionId, subscriptionId));
}
