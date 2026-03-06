---
phase: quick-3
plan: 01
subsystem: prompts
tags: [prompts, text-detection, design-language, quality]
key-files:
  created:
    - tests/prompts.test.ts
  modified:
    - lib/prompts.ts
decisions:
  - "Used regex patterns for text-request detection rather than LLM-based detection for zero-latency prompt building"
  - "Softened text prohibition to 'Avoid' instead of 'Never' to let the conditional override feel natural"
  - "Trimmed design language to ~1450 chars (from ~2590) by removing redundancy while keeping all critical instructions"
metrics:
  duration: "3m 49s"
  completed: "2026-03-06"
  tasks: 2
  files: 2
---

# Quick Task 3: Improve Icon Generation Prompts Summary

Conditional text-request detection in buildCreatePrompt with tighter, less AI-slop-inducing design language.

## What Was Done

### Task 1: Add tests for prompt text-request handling and color guidance (TDD RED)
**Commit:** `f343869`

Created `tests/prompts.test.ts` with 7 test cases covering:
- Text-request detection for "with X text", "include the text X", "text that says X" patterns
- Default text discouragement when user does NOT request text
- Color guidance quality (no "saturated and energetic", no "vibrant, high-contrast")
- Design language conciseness (under 1500 characters)

### Task 2: Rewrite ICON_DESIGN_LANGUAGE and add conditional text handling (TDD GREEN)
**Commit:** `6978195`

Four changes to `lib/prompts.ts`:

1. **Conditional text prohibition:** Changed "Never include text, words, or letters in the icon unless the brand IS a single letter" to "Avoid text, words, or letters in the icon unless specifically requested"

2. **Text-request detection in buildCreatePrompt:** Added `detectTextRequest()` function with 4 regex patterns that extract the requested text and append a TEXT IN ICON instruction block when detected

3. **Tighter COLOR & LIGHTING:** Replaced "vibrant, high-contrast" / "saturated and energetic" guidance with references to specific top apps (Spotify, Duolingo, Headspace) and preference for solid colors over complex gradients

4. **Trimmed design language:** Reduced from ~2590 to ~1450 characters by tightening VISUAL STYLE, COMPOSITION, and BACKGROUND sections without losing any critical instructions

## Deviations from Plan

None - plan executed exactly as written.

## Verification

- All 7 tests pass (`npx vitest run tests/prompts.test.ts`)
- Build passes (`npm run build`)
- Manual check: `buildCreatePrompt('CalAI', 'cal tracker AI app, with CalAI text', 'Health & Fitness')` includes TEXT IN ICON block with "CalAI" and does NOT contain "Never include text"
