import { describe, it, expect, vi, beforeEach } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */

// Use vi.hoisted so mocks are available inside vi.mock factories
const {
  mockConstructEvent,
  mockSubscriptionsRetrieve,
  mockDbUpdate,
  mockDbInsert,
  mockDbExecute,
  mockFindFirst,
} = vi.hoisted(() => {
  const mockConstructEvent = vi.fn();
  const mockSubscriptionsRetrieve = vi.fn();
  const mockDbUpdate = vi.fn((): any => ({
    set: vi.fn((): any => ({
      where: vi.fn((): any => ({
        returning: vi.fn((): any => []),
      })),
    })),
  }));
  const mockDbInsert = vi.fn((): any => ({
    values: vi.fn((): any => ({
      onConflictDoUpdate: vi.fn(),
      onConflictDoNothing: vi.fn(),
    })),
  }));
  const mockDbExecute = vi.fn();
  const mockFindFirst = vi.fn();
  return {
    mockConstructEvent,
    mockSubscriptionsRetrieve,
    mockDbUpdate,
    mockDbInsert,
    mockDbExecute,
    mockFindFirst,
  };
});

vi.mock("stripe", () => ({
  default: class MockStripe {
    constructor() {
      // Mock constructor
    }
    webhooks = {
      constructEvent: (...args: any[]) => mockConstructEvent(...args),
    };
    subscriptions = {
      retrieve: (...args: any[]) => mockSubscriptionsRetrieve(...args),
    };
    customers = {
      create: vi.fn(() => ({ id: "cus_test" })),
    };
  },
}));

const mockWebhookFindFirst = vi.hoisted(() => vi.fn().mockResolvedValue(null));

vi.mock("@/lib/db", () => ({
  db: {
    query: {
      subscriptions: {
        findFirst: mockFindFirst,
      },
      processedWebhookEvents: {
        findFirst: mockWebhookFindFirst,
      },
    },
    insert: mockDbInsert,
    update: mockDbUpdate,
    execute: mockDbExecute,
  },
}));

import { POST } from "@/app/api/stripe/webhook/route";

function makeRequest(body: string, signature: string | null): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (signature) headers.set("stripe-signature", signature);
  return new Request("http://localhost:3000/api/stripe/webhook", {
    method: "POST",
    headers,
    body,
  });
}

describe("Stripe webhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 when stripe-signature header is missing", async () => {
    const req = makeRequest("{}", null);
    const res = await POST(req as never);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("signature");
  });

  it("returns 400 when signature verification fails", async () => {
    mockConstructEvent.mockImplementation(() => {
      throw new Error("Invalid signature");
    });

    const req = makeRequest("{}", "sig_invalid");
    const res = await POST(req as never);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("Invalid signature");
  });

  it("returns 200 for valid checkout.session.completed event", async () => {
    mockConstructEvent.mockReturnValue({
      id: "evt_checkout_1",
      type: "checkout.session.completed",
      data: {
        object: {
          metadata: { userId: "user-1", plan: "pro", interval: "monthly" },
          subscription: "sub_test",
          customer: "cus_test",
        },
      },
    });

    mockSubscriptionsRetrieve.mockResolvedValue({
      id: "sub_test",
      current_period_start: Math.floor(Date.now() / 1000),
      current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400,
    });

    const req = makeRequest("{}", "sig_valid");
    const res = await POST(req as never);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.received).toBe(true);

    expect(mockDbUpdate).toHaveBeenCalled();
    expect(mockDbInsert).toHaveBeenCalled();
  });

  it("returns 200 for checkout.session.completed with topup", async () => {
    mockConstructEvent.mockReturnValue({
      id: "evt_topup_1",
      type: "checkout.session.completed",
      data: {
        object: {
          metadata: { userId: "user-1", type: "topup", credits: "25" },
        },
      },
    });

    const req = makeRequest("{}", "sig_valid");
    const res = await POST(req as never);
    expect(res.status).toBe(200);

    // Should have added bonus credits (via Drizzle parameterized update, not raw SQL)
    expect(mockDbUpdate).toHaveBeenCalled();
    expect(mockDbInsert).toHaveBeenCalled();
  });

  it("returns 200 for customer.subscription.deleted (downgrade to free)", async () => {
    mockConstructEvent.mockReturnValue({
      id: "evt_sub_deleted_1",
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_test",
          metadata: { userId: "user-1" },
        },
      },
    });

    const req = makeRequest("{}", "sig_valid");
    const res = await POST(req as never);
    expect(res.status).toBe(200);
    expect(mockDbUpdate).toHaveBeenCalled();
  });

  it("returns 200 for invoice.payment_failed (marks past_due)", async () => {
    mockConstructEvent.mockReturnValue({
      id: "evt_invoice_failed_1",
      type: "invoice.payment_failed",
      data: {
        object: {
          subscription: "sub_test",
        },
      },
    });

    const req = makeRequest("{}", "sig_valid");
    const res = await POST(req as never);
    expect(res.status).toBe(200);
    expect(mockDbUpdate).toHaveBeenCalled();
  });

  it("returns 200 for invoice.payment_succeeded (resets monthly credits)", async () => {
    mockConstructEvent.mockReturnValue({
      id: "evt_invoice_success_1",
      type: "invoice.payment_succeeded",
      data: {
        object: {
          subscription: "sub_test_123",
        },
      },
    });

    mockFindFirst.mockResolvedValue({
      userId: "user-1",
      plan: "pro",
    });

    mockSubscriptionsRetrieve.mockResolvedValue({
      current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400,
    });

    const req = makeRequest("{}", "sig_valid");
    const res = await POST(req as never);
    expect(res.status).toBe(200);
    expect(mockDbUpdate).toHaveBeenCalled();
    expect(mockDbInsert).toHaveBeenCalled();
  });

  it("skips checkout handler when userId is missing from metadata", async () => {
    mockConstructEvent.mockReturnValue({
      id: "evt_no_user_1",
      type: "checkout.session.completed",
      data: {
        object: {
          metadata: {},
        },
      },
    });

    const req = makeRequest("{}", "sig_valid");
    const res = await POST(req as never);
    expect(res.status).toBe(200);
    expect(mockDbUpdate).not.toHaveBeenCalled();
    // Only the idempotency insert should have been called (not checkout-related inserts)
    expect(mockDbInsert).toHaveBeenCalledTimes(1);
  });

  it("returns 200 for unhandled event types (acknowledges receipt)", async () => {
    mockConstructEvent.mockReturnValue({
      id: "evt_unhandled_1",
      type: "product.created",
      data: { object: {} },
    });

    const req = makeRequest("{}", "sig_valid");
    const res = await POST(req as never);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.received).toBe(true);
  });
});
