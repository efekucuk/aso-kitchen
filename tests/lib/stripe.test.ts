import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock Stripe constructor with class syntax (Stripe is instantiated with `new`)
vi.mock("stripe", () => ({
  default: class MockStripe {
    constructor() {
      // Mock constructor
    }
    customers = { create: vi.fn() };
    checkout = { sessions: { create: vi.fn() } };
    billingPortal = { sessions: { create: vi.fn() } };
    subscriptions = { retrieve: vi.fn() };
    webhooks = { constructEvent: vi.fn() };
  },
}));

vi.mock("@/lib/db", () => ({
  db: {
    query: {
      subscriptions: { findFirst: vi.fn() },
    },
  },
}));

describe("stripe utilities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_PRICE_PRO_MONTHLY = "price_pro_monthly";
    process.env.STRIPE_PRICE_PRO_YEARLY = "price_pro_yearly";
    process.env.STRIPE_PRICE_STUDIO_MONTHLY = "price_studio_monthly";
    process.env.STRIPE_PRICE_STUDIO_YEARLY = "price_studio_yearly";
  });

  describe("priceIdToPlan", () => {
    it("maps pro monthly price to pro", async () => {
      const { priceIdToPlan } = await import("@/lib/stripe");
      expect(priceIdToPlan("price_pro_monthly")).toBe("pro");
    });

    it("maps pro yearly price to pro", async () => {
      const { priceIdToPlan } = await import("@/lib/stripe");
      expect(priceIdToPlan("price_pro_yearly")).toBe("pro");
    });

    it("maps studio monthly price to studio", async () => {
      const { priceIdToPlan } = await import("@/lib/stripe");
      expect(priceIdToPlan("price_studio_monthly")).toBe("studio");
    });

    it("maps studio yearly price to studio", async () => {
      const { priceIdToPlan } = await import("@/lib/stripe");
      expect(priceIdToPlan("price_studio_yearly")).toBe("studio");
    });

    it("returns null for unknown price ID", async () => {
      const { priceIdToPlan } = await import("@/lib/stripe");
      expect(priceIdToPlan("price_unknown")).toBeNull();
    });
  });

  describe("planToCredits", () => {
    it("returns 75 for pro plan", async () => {
      const { planToCredits } = await import("@/lib/stripe");
      expect(planToCredits("pro")).toBe(75);
    });

    it("returns 200 for studio plan", async () => {
      const { planToCredits } = await import("@/lib/stripe");
      expect(planToCredits("studio")).toBe(200);
    });

    it("returns 10 for free plan", async () => {
      const { planToCredits } = await import("@/lib/stripe");
      expect(planToCredits("free")).toBe(10);
    });

    it("returns 10 for unknown plan (defaults to free)", async () => {
      const { planToCredits } = await import("@/lib/stripe");
      expect(planToCredits("nonexistent")).toBe(10);
    });
  });
});
