---
phase: quick-3
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - lib/prompts.ts
  - lib/prompts.test.ts
autonomous: true
requirements: [PROMPT-TEXT, PROMPT-QUALITY]

must_haves:
  truths:
    - "When user explicitly requests text (e.g. 'with CalAI text'), the generated prompt includes that text request and does NOT prohibit text"
    - "When user does NOT request text, the prompt still discourages text in icons"
    - "Color guidance emphasizes clean professional palettes, not neon/gradient AI slop"
    - "Design language is concise enough for Nano Banana 2 to follow without defaulting to generic output"
  artifacts:
    - path: "lib/prompts.ts"
      provides: "Improved icon generation prompts"
    - path: "lib/prompts.test.ts"
      provides: "Tests verifying text-request passthrough and prompt quality"
  key_links:
    - from: "lib/prompts.ts"
      to: "buildCreatePrompt"
      via: "appDescription parameter carries user's raw text including text requests"
      pattern: "appDescription"
---

<objective>
Fix icon generation prompts to (1) respect user text requests instead of blanket-prohibiting text, and (2) produce cleaner, more professional icons by reducing AI-aesthetic gradient bias.

Purpose: Users explicitly requesting text like "with CalAI text" get icons without any text because the system prompt forbids it. Additionally, the overly verbose design language and "vibrant/energetic/saturated" color guidance pushes Nano Banana 2 toward generic neon gradient AI slop instead of clean professional icons.

Output: Updated `lib/prompts.ts` with conditional text handling and tighter design language, plus tests.
</objective>

<execution_context>
@C:/Users/ADX/.claude/get-shit-done/workflows/execute-plan.md
@C:/Users/ADX/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@lib/prompts.ts
@lib/infer-mode.ts
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Add tests for prompt text-request handling and color guidance</name>
  <files>lib/prompts.test.ts</files>
  <behavior>
    - Test: buildCreatePrompt with appDescription containing "with CalAI text" should include "CalAI" in the output prompt and should NOT contain "Never include text, words, or letters"
    - Test: buildCreatePrompt with appDescription NOT containing text requests (e.g. "a calorie tracking app") should still discourage text in icons
    - Test: ICON_DESIGN_LANGUAGE (or the create prompt output) should NOT contain "saturated and energetic" or "vibrant, high-contrast"
    - Test: buildCreatePrompt output is under 1500 characters for the design language portion (conciseness check)
  </behavior>
  <action>
    Create `lib/prompts.test.ts` using Vitest. Import `buildCreatePrompt` from `./prompts`. Write tests for the four behaviors above. The text-request detection should check if appDescription contains patterns like "with X text", "include X text", "showing X", "that says X", "with the text X", "X text on it". Run tests -- they should FAIL (red) since prompts.ts hasn't been updated yet.
  </action>
  <verify>
    <automated>npx vitest run lib/prompts.test.ts 2>&1 | tail -20</automated>
  </verify>
  <done>Test file exists with 4+ test cases, all currently failing (red phase)</done>
</task>

<task type="auto">
  <name>Task 2: Rewrite ICON_DESIGN_LANGUAGE and add conditional text handling</name>
  <files>lib/prompts.ts</files>
  <action>
    Make three targeted changes to `lib/prompts.ts`:

    **Change 1: Make text prohibition conditional in ICON_DESIGN_LANGUAGE.**
    Replace the blanket "Never include text, words, or letters in the icon unless the brand IS a single letter" with a softer default: "Avoid text, words, or letters in the icon unless specifically requested." This is the baseline that gets overridden when user asks for text.

    **Change 2: Add text-request detection in `buildCreatePrompt`.**
    Before returning the prompt, detect if `appDescription` contains text-request patterns:
    - Regex patterns: `/with\s+["']?(\w[\w\s]*?)["']?\s+text/i`, `/text\s+(?:that\s+)?(?:says?|reading|showing)\s+["']?(.+?)["']?/i`, `/include\s+(?:the\s+)?(?:text|word|name)\s+["']?(.+?)["']?/i`, `/["'](\w[\w\s]*?)["']\s+(?:text|written|displayed)/i`
    If detected, append a TEXT INSTRUCTION block to the prompt:
    ```
    TEXT IN ICON:
    The user has specifically requested text in this icon. Include the text "${extractedText}" prominently and legibly in the icon design. Make it an integral part of the composition — clean, well-kerned typography that looks intentionally designed, not slapped on. The text should be readable even at 60x60 pixels.
    ```

    **Change 3: Tighten COLOR & LIGHTING section.**
    Replace:
    ```
    Use a vibrant, high-contrast color palette with no more than 3-4 dominant colors. Lighting should come from a consistent top-left source, creating soft depth with gentle shadows and highlights. Colors should be saturated and energetic but harmonious — no muddy tones, no washed-out pastels.
    ```
    With:
    ```
    Use a clean, confident color palette with 2-3 dominant colors. Study how top App Store icons use color: Spotify (single bold green), Duolingo (bright but clean green), Headspace (warm orange). Prefer solid colors or very subtle single-direction gradients over complex multi-color gradients. Lighting from top-left with soft depth. Avoid neon glows, rainbow gradients, or overly complex color schemes — simplicity reads better at small sizes.
    ```

    **Change 4: Trim VISUAL STYLE for conciseness.**
    Replace the current verbose VISUAL STYLE paragraph with:
    ```
    VISUAL STYLE:
    Create a polished, high-fidelity icon in a modern mobile style. Think of top App Store icons — Duolingo, Spotify, Notion, Clash Royale. Use smooth shapes with subtle depth (soft shadows, gentle highlights). The style should feel premium and contemporary. Avoid over-designed complexity — the best icons are deceptively simple.
    ```

    All other sections (COMPOSITION RULES, BACKGROUND, STRICT PROHIBITIONS minus text change) remain the same.
  </action>
  <verify>
    <automated>npx vitest run lib/prompts.test.ts 2>&1 | tail -20</automated>
  </verify>
  <done>All tests pass. buildCreatePrompt with text requests includes text instruction. Without text requests, text is discouraged. Color guidance no longer pushes toward neon gradients. Design language is more concise.</done>
</task>

</tasks>

<verification>
- `npx vitest run lib/prompts.test.ts` — all tests pass
- `npm run build` — no TypeScript errors
- Manual review: read the generated prompt for "cal tracker AI app, with CalAI text" and confirm it includes CalAI text instruction and does NOT contain "Never include text"
</verification>

<success_criteria>
- User text requests (e.g. "with CalAI text") are detected and passed through to the model as explicit text instructions
- Default behavior still discourages text in icons when user doesn't request it
- Color guidance emphasizes clean professional palettes over neon/gradient aesthetics
- Design language is shorter and more direct
- All existing prompt functions (buildRemixPrompt, buildLiveOpsPrompt) are unchanged
- Build passes with no errors
</success_criteria>

<output>
After completion, create `.planning/quick/3-improve-icon-generation-prompts-respect-/3-SUMMARY.md`
</output>
