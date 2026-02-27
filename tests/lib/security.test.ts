import { describe, it, expect } from "vitest";
import { sanitizePrompt, SECURITY_HEADERS } from "@/lib/security";

describe("sanitizePrompt", () => {
  it("removes control characters", () => {
    const input = "Hello\x00World\x08Test\x1F";
    const result = sanitizePrompt(input);
    expect(result).toBe("HelloWorldTest");
  });

  it("preserves normal whitespace (spaces, newlines, tabs)", () => {
    const input = "Hello World\nNew line\tTabbed";
    const result = sanitizePrompt(input);
    expect(result).toBe(input);
  });

  it("trims whitespace", () => {
    const result = sanitizePrompt("  hello  ");
    expect(result).toBe("hello");
  });

  it("enforces max length", () => {
    const long = "a".repeat(3000);
    const result = sanitizePrompt(long, 100);
    expect(result.length).toBe(100);
  });

  it("uses default max length of 2000", () => {
    const long = "a".repeat(3000);
    const result = sanitizePrompt(long);
    expect(result.length).toBe(2000);
  });

  it("handles empty string", () => {
    expect(sanitizePrompt("")).toBe("");
  });

  it("handles string with only control characters", () => {
    expect(sanitizePrompt("\x00\x01\x02")).toBe("");
  });
});

describe("SECURITY_HEADERS", () => {
  it("includes all required security headers", () => {
    expect(SECURITY_HEADERS).toHaveProperty("X-Content-Type-Options", "nosniff");
    expect(SECURITY_HEADERS).toHaveProperty("X-Frame-Options", "DENY");
    expect(SECURITY_HEADERS).toHaveProperty("X-XSS-Protection", "0");
    expect(SECURITY_HEADERS).toHaveProperty("Referrer-Policy");
    expect(SECURITY_HEADERS).toHaveProperty("Permissions-Policy");
  });

  it("disables XSS auditor (modern best practice)", () => {
    expect(SECURITY_HEADERS["X-XSS-Protection"]).toBe("0");
  });
});
