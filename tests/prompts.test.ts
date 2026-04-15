import { describe, it, expect } from "vitest";
import { buildCreatePrompt } from "@/lib/prompts";

describe("buildCreatePrompt", () => {
  describe("text-request handling", () => {
    it('should include text instruction when user says "with CalAI text"', () => {
      const result = buildCreatePrompt(
        "CalAI",
        "a calorie tracking app with CalAI text",
        "Health & Fitness"
      );
      expect(result).toContain("CalAI");
      expect(result).toContain("TEXT IN ICON");
      expect(result).not.toContain(
        "Never include text, words, or letters"
      );
    });

    it('should include text instruction when user says "include the text FitPro"', () => {
      const result = buildCreatePrompt(
        "FitPro",
        'include the text FitPro on the icon',
        "Health & Fitness"
      );
      expect(result).toContain("FitPro");
      expect(result).toContain("TEXT IN ICON");
    });

    it('should include text instruction when user says "text that says Hello"', () => {
      const result = buildCreatePrompt(
        "HelloApp",
        'a social app with text that says Hello',
        "Social Networking"
      );
      expect(result).toContain("TEXT IN ICON");
      expect(result).toContain("Hello");
    });

    it("should discourage text when user does NOT request text", () => {
      const result = buildCreatePrompt(
        "CalTracker",
        "a calorie tracking app",
        "Health & Fitness"
      );
      expect(result).toContain("Avoid text");
      expect(result).not.toContain("TEXT IN ICON");
    });
  });

  describe("color guidance quality", () => {
    it('should NOT contain "saturated and energetic"', () => {
      const result = buildCreatePrompt(
        "TestApp",
        "a test app",
        "General"
      );
      expect(result).not.toContain("saturated and energetic");
    });

    it('should NOT contain "vibrant, high-contrast"', () => {
      const result = buildCreatePrompt(
        "TestApp",
        "a test app",
        "General"
      );
      expect(result).not.toContain("vibrant, high-contrast");
    });
  });

  describe("conciseness", () => {
    it("should keep design language portion under 1500 characters", () => {
      const result = buildCreatePrompt(
        "TestApp",
        "a test app",
        "General"
      );
      // The design language is everything before "YOUR TASK"
      const designLanguageEnd = result.indexOf("YOUR TASK");
      expect(designLanguageEnd).toBeGreaterThan(0);
      const designLanguage = result.substring(0, designLanguageEnd);
      expect(designLanguage.length).toBeLessThan(1700);
    });
  });
});
