import Stripe from "stripe";
import { db } from "@/lib/db";
import { subscriptions, users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const PRICE_MAP: Record<string, string | undefined> = {
  pro_monthly: process.env.STRIPE_PRICE_PRO_MONTHLY,
  pro_yearly: process.env.STRIPE_PRICE_PRO_YEARLY,
  studio_monthly: process.env.STRIPE_PRICE_STUDIO_MONTHLY,
  studio_yearly: process.env.STRIPE_PRICE_STUDIO_YEARLY,
  topup_25: process.env.STRIPE_PRICE_TOPUP_25,
};

/**
 * Get or create a Stripe customer for a user.
 */
export async function getOrCreateCustomer(
  userId: string,
  email: string,
  name?: string
): Promise<string> {
  // Check if user already has a Stripe customer
  const sub = await db.query.subscriptions.findFirst({
    where: eq(subscriptions.userId, userId),
  });

  if (sub?.stripeCustomerId) {
    return sub.stripeCustomerId;
  }

  // Create Stripe customer
  const customer = await stripe.customers.create({
    email,
    name: name || undefined,
    metadata: { userId },
  });

  return customer.id;
}

/**
 * Create a Stripe Checkout session for a subscription.
 */
export async function createCheckoutSession(
  customerId: string,
  plan: "pro" | "studio",
  interval: "monthly" | "yearly",
  userId: string,
  returnUrl: string
): Promise<string> {
  const priceId = PRICE_MAP[`${plan}_${interval}`];
  if (!priceId) {
    throw new Error(`No price configured for ${plan}_${interval}`);
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${returnUrl}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: returnUrl,
    metadata: { userId, plan, interval },
    subscription_data: {
      metadata: { userId, plan },
    },
  });

  return session.url!;
}

/**
 * Create a Stripe Checkout session for a credit top-up.
 */
export async function createTopupCheckoutSession(
  customerId: string,
  userId: string,
  returnUrl: string
): Promise<string> {
  const priceId = PRICE_MAP.topup_25;
  if (!priceId) {
    throw new Error("No price configured for top-up");
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "payment",
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${returnUrl}?topup=success`,
    cancel_url: returnUrl,
    metadata: { userId, type: "topup", credits: "25" },
  });

  return session.url!;
}

/**
 * Create a Stripe Customer Portal session.
 */
export async function createPortalSession(
  customerId: string,
  returnUrl: string
): Promise<string> {
  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl,
  });

  return session.url;
}

/**
 * Map a Stripe price ID to a plan name.
 */
export function priceIdToPlan(priceId: string): "pro" | "studio" | null {
  if (
    priceId === process.env.STRIPE_PRICE_PRO_MONTHLY ||
    priceId === process.env.STRIPE_PRICE_PRO_YEARLY
  ) {
    return "pro";
  }
  if (
    priceId === process.env.STRIPE_PRICE_STUDIO_MONTHLY ||
    priceId === process.env.STRIPE_PRICE_STUDIO_YEARLY
  ) {
    return "studio";
  }
  return null;
}

/**
 * Map a plan name to its monthly credit allocation.
 */
export function planToCredits(plan: string): number {
  switch (plan) {
    case "pro":
      return 75;
    case "studio":
      return 200;
    default:
      return 10;
  }
}
