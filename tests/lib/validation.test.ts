import { describe, it, expect } from "vitest";
import {
  validateGenerateRequest,
  validateUpscaleRequest,
  isValidAppStoreUrl,
} from "@/lib/validation";

describe("validateGenerateRequest", () => {
  it("rejects null body", () => {
    const result = validateGenerateRequest(null);
    expect(result.valid).toBe(false);
  });

  it("rejects non-object body", () => {
    const result = validateGenerateRequest("hello");
    expect(result.valid).toBe(false);
  });

  it("rejects invalid mode", () => {
    const result = validateGenerateRequest({ mode: "invalid" });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("mode");
  });

  it("rejects batchSize out of range", () => {
    const r1 = validateGenerateRequest({ mode: "create", batchSize: 0, appName: "X", appDescription: "Y" });
    expect(r1.valid).toBe(false);

    const r2 = validateGenerateRequest({ mode: "create", batchSize: 4, appName: "X", appDescription: "Y" });
    expect(r2.valid).toBe(false);

    const r3 = validateGenerateRequest({ mode: "create", batchSize: 1.5, appName: "X", appDescription: "Y" });
    expect(r3.valid).toBe(false);
  });

  it("rejects prompt over max length", () => {
    const result = validateGenerateRequest({
      mode: "remix",
      prompt: "a".repeat(2001),
      imageUrl: "https://example.com/icon.png",
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("2000");
  });

  it("rejects invalid imageUrl", () => {
    const result = validateGenerateRequest({
      mode: "remix",
      prompt: "test",
      imageUrl: "not-a-url",
    });
    expect(result.valid).toBe(false);
  });

  it("rejects invalid resolution", () => {
    const result = validateGenerateRequest({
      mode: "create",
      appName: "X",
      appDescription: "Y",
      resolution: "8K",
    });
    expect(result.valid).toBe(false);
  });

  it("validates create mode requires appName and appDescription", () => {
    const r1 = validateGenerateRequest({ mode: "create" });
    expect(r1.valid).toBe(false);

    const r2 = validateGenerateRequest({ mode: "create", appName: "X" });
    expect(r2.valid).toBe(false);

    const r3 = validateGenerateRequest({ mode: "create", appName: "X", appDescription: "Y" });
    expect(r3.valid).toBe(true);
  });

  it("validates remix mode requires prompt and imageUrl", () => {
    const r1 = validateGenerateRequest({ mode: "remix", prompt: "test" });
    expect(r1.valid).toBe(false);

    const r2 = validateGenerateRequest({
      mode: "remix",
      prompt: "test",
      imageUrl: "https://example.com/icon.png",
    });
    expect(r2.valid).toBe(true);
  });

  it("validates liveops mode requires theme and imageUrl", () => {
    const r1 = validateGenerateRequest({ mode: "liveops", theme: "fake" });
    expect(r1.valid).toBe(false);

    const r2 = validateGenerateRequest({
      mode: "liveops",
      theme: "halloween",
      imageUrl: "https://example.com/icon.png",
    });
    expect(r2.valid).toBe(true);
  });

  it("rejects referenceImages with more than 3 items", () => {
    const result = validateGenerateRequest({
      mode: "create",
      appName: "X",
      appDescription: "Y",
      referenceImages: [
        "https://a.com/1.png",
        "https://a.com/2.png",
        "https://a.com/3.png",
        "https://a.com/4.png",
      ],
    });
    expect(result.valid).toBe(false);
  });

  it("accepts valid referenceImages", () => {
    const result = validateGenerateRequest({
      mode: "create",
      appName: "X",
      appDescription: "Y",
      referenceImages: ["https://a.com/1.png", "https://a.com/2.png"],
    });
    expect(result.valid).toBe(true);
  });
});

describe("validateUpscaleRequest", () => {
  it("rejects missing imageUrl", () => {
    const result = validateUpscaleRequest({ resolution: "2K" });
    expect(result.valid).toBe(false);
  });

  it("rejects invalid resolution", () => {
    const result = validateUpscaleRequest({
      imageUrl: "https://example.com/img.png",
      resolution: "3K",
    });
    expect(result.valid).toBe(false);
  });

  it("accepts valid upscale request", () => {
    const result = validateUpscaleRequest({
      imageUrl: "https://example.com/img.png",
      resolution: "4K",
    });
    expect(result.valid).toBe(true);
  });
});

describe("isValidAppStoreUrl", () => {
  it("accepts valid apps.apple.com URL", () => {
    expect(
      isValidAppStoreUrl("https://apps.apple.com/us/app/test-app/id123456789")
    ).toBe(true);
  });

  it("accepts itunes.apple.com URL with id in path", () => {
    expect(
      isValidAppStoreUrl("https://itunes.apple.com/us/app/test-app/id123456789")
    ).toBe(true);
  });

  it("rejects non-Apple URLs", () => {
    expect(isValidAppStoreUrl("https://google.com/id123456789")).toBe(false);
  });

  it("rejects URLs without app ID", () => {
    expect(isValidAppStoreUrl("https://apps.apple.com/us/app")).toBe(false);
  });

  it("rejects malformed URLs", () => {
    expect(isValidAppStoreUrl("not-a-url")).toBe(false);
  });
});
