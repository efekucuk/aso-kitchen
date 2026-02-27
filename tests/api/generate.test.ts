import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  validateGenerateRequest,
  validateUpscaleRequest,
} from "@/lib/validation";
import { sanitizePrompt } from "@/lib/security";

// Mock all backend dependencies
vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    query: {
      creditBalances: { findFirst: vi.fn() },
      creditTransactions: { findMany: vi.fn() },
    },
    insert: vi.fn(() => ({
      values: vi.fn(() => ({
        returning: vi.fn(() => [{ id: "gen-1" }]),
        onConflictDoNothing: vi.fn(),
      })),
    })),
    update: vi.fn(() => ({
      set: vi.fn(() => ({
        where: vi.fn(() => ({
          returning: vi.fn(() => []),
          catch: vi.fn(),
        })),
      })),
    })),
  },
}));

vi.mock("@/lib/rate-limit-redis", () => ({
  checkRateLimit: vi.fn(() => ({
    allowed: true,
    remaining: 9,
    resetAt: Date.now() + 60000,
  })),
}));

vi.mock("@/lib/replicate", () => ({
  createPrediction: vi.fn(() => ({
    imageUrl: "https://replicate.delivery/test.png",
    status: "succeeded",
    predictionId: "pred-1",
  })),
}));

vi.mock("@/lib/r2", () => ({
  uploadImageFromUrl: vi.fn(() => "https://r2.test/test.png"),
}));

describe("generate API validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("request validation", () => {
    it("rejects empty body", () => {
      const result = validateGenerateRequest({});
      expect(result.valid).toBe(false);
    });

    it("rejects missing mode", () => {
      const result = validateGenerateRequest({ prompt: "test" });
      expect(result.valid).toBe(false);
    });

    it("accepts valid create request", () => {
      const result = validateGenerateRequest({
        mode: "create",
        appName: "My App",
        appDescription: "A test app",
        batchSize: 2,
      });
      expect(result.valid).toBe(true);
    });

    it("accepts valid remix request", () => {
      const result = validateGenerateRequest({
        mode: "remix",
        prompt: "Make it blue",
        imageUrl: "https://example.com/icon.png",
      });
      expect(result.valid).toBe(true);
    });

    it("accepts valid liveops request", () => {
      const result = validateGenerateRequest({
        mode: "liveops",
        theme: "halloween",
        imageUrl: "https://example.com/icon.png",
      });
      expect(result.valid).toBe(true);
    });
  });

  describe("upscale validation", () => {
    it("rejects missing imageUrl", () => {
      const result = validateUpscaleRequest({ resolution: "2K" });
      expect(result.valid).toBe(false);
    });

    it("accepts valid upscale request", () => {
      const result = validateUpscaleRequest({
        imageUrl: "https://example.com/img.png",
        resolution: "2K",
      });
      expect(result.valid).toBe(true);
    });
  });

  describe("prompt sanitization", () => {
    it("strips control characters from prompts", () => {
      const malicious = "Normal text\x00\x08hidden\x1Fcommand";
      const sanitized = sanitizePrompt(malicious);
      expect(sanitized).not.toContain("\x00");
      expect(sanitized).not.toContain("\x08");
      expect(sanitized).not.toContain("\x1F");
      expect(sanitized).toBe("Normal texthiddencommand");
    });

    it("enforces max prompt length", () => {
      const long = "a".repeat(5000);
      const sanitized = sanitizePrompt(long, 2000);
      expect(sanitized.length).toBe(2000);
    });
  });
});
