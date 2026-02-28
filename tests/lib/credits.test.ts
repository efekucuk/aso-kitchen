import { describe, it, expect, vi, beforeEach } from "vitest";

/* eslint-disable @typescript-eslint/no-explicit-any */

// Use vi.hoisted so variables are available inside vi.mock (which is hoisted)
const {
  mockFindFirst,
  mockReturning,
  mockWhere,
  mockSet,
  mockUpdate,
  mockValues,
  mockInsert,
} = vi.hoisted(() => {
  const mockFindFirst = vi.fn();
  const mockReturning = vi.fn();
  const mockWhere = vi.fn((): any => ({ returning: mockReturning }));
  const mockSet = vi.fn((): any => ({ where: mockWhere }));
  const mockUpdate = vi.fn((): any => ({ set: mockSet }));
  const mockValues = vi.fn((): any => ({ onConflictDoNothing: vi.fn() }));
  const mockInsert = vi.fn((): any => ({ values: mockValues }));
  return { mockFindFirst, mockReturning, mockWhere, mockSet, mockUpdate, mockValues, mockInsert };
});

vi.mock("@/lib/db", () => ({
  db: {
    query: {
      creditBalances: {
        findFirst: mockFindFirst,
      },
      creditTransactions: {
        findMany: vi.fn(() => []),
      },
    },
    update: mockUpdate,
    insert: mockInsert,
  },
}));

// Import after mock
import { checkCredits, deductCredits, refundCredits, initializeCreditBalance } from "@/lib/credits";

describe("credits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: cycle not expired (no reset needed)
    mockReturning.mockResolvedValue([]);
  });

  describe("checkCredits", () => {
    it("returns allowed:true when user has sufficient monthly credits", async () => {
      mockFindFirst.mockResolvedValue({
        monthlyCredits: 10,
        monthlyUsed: 3,
        bonusCredits: 0,
        cycleResetAt: new Date(Date.now() + 86400000),
      });

      const result = await checkCredits("user-1", 1);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(7);
      expect(result.monthlyCredits).toBe(10);
      expect(result.monthlyUsed).toBe(3);
    });

    it("returns allowed:false when user has exhausted all credits", async () => {
      mockFindFirst.mockResolvedValue({
        monthlyCredits: 10,
        monthlyUsed: 10,
        bonusCredits: 0,
        cycleResetAt: new Date(Date.now() + 86400000),
      });

      const result = await checkCredits("user-1", 1);

      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
    });

    it("returns allowed:false when no balance exists (new/unknown user)", async () => {
      mockFindFirst.mockResolvedValue(undefined);

      const result = await checkCredits("ghost-user", 1);

      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
      expect(result.monthlyCredits).toBe(0);
    });

    it("includes bonus credits in available balance", async () => {
      mockFindFirst.mockResolvedValue({
        monthlyCredits: 10,
        monthlyUsed: 10,
        bonusCredits: 5,
        cycleResetAt: new Date(Date.now() + 86400000),
      });

      const result = await checkCredits("user-1", 3);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(5); // 10 - 10 + 5
    });

    it("rejects batch that exceeds remaining credits", async () => {
      mockFindFirst.mockResolvedValue({
        monthlyCredits: 10,
        monthlyUsed: 8,
        bonusCredits: 0,
        cycleResetAt: new Date(Date.now() + 86400000),
      });

      const batch3 = await checkCredits("user-1", 3);
      expect(batch3.allowed).toBe(false);

      const batch2 = await checkCredits("user-1", 2);
      expect(batch2.allowed).toBe(true);
    });

    it("allows exactly remaining amount", async () => {
      mockFindFirst.mockResolvedValue({
        monthlyCredits: 10,
        monthlyUsed: 7,
        bonusCredits: 0,
        cycleResetAt: new Date(Date.now() + 86400000),
      });

      const result = await checkCredits("user-1", 3);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(3);
    });

    it("defaults to amount=1 if not specified", async () => {
      mockFindFirst.mockResolvedValue({
        monthlyCredits: 10,
        monthlyUsed: 9,
        bonusCredits: 0,
        cycleResetAt: new Date(Date.now() + 86400000),
      });

      const result = await checkCredits("user-1");
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(1);
    });
  });

  describe("deductCredits", () => {
    it("returns null when atomic update matches 0 rows (insufficient credits)", async () => {
      mockReturning.mockResolvedValue([]);

      const result = await deductCredits("user-1", 5);

      expect(result).toBeNull();
      // Should NOT insert a transaction record when deduction fails
      expect(mockInsert).not.toHaveBeenCalled();
    });

    it("returns updated balance and records transaction on success", async () => {
      mockReturning.mockResolvedValue([
        {
          monthlyCredits: 75,
          monthlyUsed: 5,
          bonusCredits: 0,
          cycleResetAt: new Date(Date.now() + 86400000),
        },
      ]);

      const result = await deductCredits("user-1", 5, "gen-abc", "Batch generation");

      expect(result).not.toBeNull();
      expect(result!.allowed).toBe(true);
      expect(result!.remaining).toBe(70);
      expect(result!.monthlyUsed).toBe(5);
      // Transaction recorded
      expect(mockInsert).toHaveBeenCalled();
    });
  });

  describe("refundCredits", () => {
    it("calls update with returning and inserts refund transaction on success", async () => {
      mockReturning.mockResolvedValue([
        { monthlyCredits: 10, monthlyUsed: 5, bonusCredits: 0, cycleResetAt: new Date() },
      ]);

      const result = await refundCredits("user-1", 3, "gen-abc", "Canceled generation");

      expect(result).toBe(true);
      expect(mockUpdate).toHaveBeenCalled();
      expect(mockInsert).toHaveBeenCalled();
    });

    it("returns false when no rows matched (nothing to refund)", async () => {
      mockReturning.mockResolvedValue([]);

      const result = await refundCredits("user-1", 3, "gen-abc", "Canceled generation");

      expect(result).toBe(false);
    });

    it("returns false for zero or negative amount", async () => {
      const result = await refundCredits("user-1", 0);
      expect(result).toBe(false);
    });
  });

  describe("initializeCreditBalance", () => {
    it("inserts 10 monthly credits for new user with conflict guard", async () => {
      await initializeCreditBalance("new-user");

      expect(mockInsert).toHaveBeenCalled();
      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "new-user",
          monthlyCredits: 10,
          monthlyUsed: 0,
          bonusCredits: 0,
        })
      );
    });
  });
});
