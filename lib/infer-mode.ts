import type { GenerateParams, Mode } from "@/lib/types";
import type { WorkspaceState } from "@/lib/workspace-context";

/**
 * Infer the generation mode and build GenerateParams from the current workspace state.
 *
 * Priority:
 * 1. Image + seasonal theme → liveops
 * 2. Image + text → remix
 * 3. Existing results + text (no new image) → refinement (remix from first succeeded result)
 * 4. Text only → create
 */
export function inferGenerateParams(state: WorkspaceState): GenerateParams {
  const {
    inputText,
    attachedImage,
    attachedAppData,
    batchSize,
    brandColors,
    referenceImages,
    stylePreset,
    seasonalTheme,
    results,
  } = state;

  const text = inputText.trim();
  const hasImage = !!attachedImage;
  const hasResults = results.some((r) => r.status === "succeeded" && r.imageUrl);
  const firstSucceededUrl = results.find((r) => r.status === "succeeded" && r.imageUrl)?.imageUrl;

  const base = {
    batchSize,
    resolution: "1K" as const,
    brandColors: brandColors.length > 0 ? brandColors : undefined,
    referenceImages: referenceImages.length > 0 ? referenceImages.map((r) => r.url) : undefined,
  };

  // 1. Image + seasonal theme → liveops
  if (hasImage && seasonalTheme) {
    return {
      ...base,
      mode: "liveops" as Mode,
      imageUrl: attachedImage!.url,
      theme: seasonalTheme,
    };
  }

  // 2. Image + text → remix
  if (hasImage && text) {
    return {
      ...base,
      mode: "remix" as Mode,
      imageUrl: attachedImage!.url,
      prompt: text,
    };
  }

  // 3. Image only (no text, no theme) → remix with generic prompt
  if (hasImage && !text && !seasonalTheme) {
    return {
      ...base,
      mode: "remix" as Mode,
      imageUrl: attachedImage!.url,
      prompt: "Redesign this icon with a fresh, modern look",
    };
  }

  // 4. Existing results + text (no new image) → refinement
  if (!hasImage && hasResults && text && firstSucceededUrl) {
    return {
      ...base,
      mode: "remix" as Mode,
      imageUrl: firstSucceededUrl,
      prompt: text,
    };
  }

  // 5. Text only → create
  const parsed = parseCreateFromText(text, attachedAppData);
  return {
    ...base,
    mode: "create" as Mode,
    batchSize,
    appName: parsed.appName,
    appDescription: parsed.appDescription,
    genre: parsed.genre,
    stylePreferences: stylePreset || undefined,
  };
}

function parseCreateFromText(
  text: string,
  appData: { name: string; description: string; genre: string } | null
): { appName: string; appDescription: string; genre: string } {
  // If we have app data from a lookup, use it
  if (appData) {
    return {
      appName: appData.name,
      appDescription: text || appData.description,
      genre: appData.genre || "General",
    };
  }

  // Try to extract app name from patterns like "called X" or "named X"
  const calledMatch = text.match(/(?:called|named)\s+["']?([^"',.\n]+)["']?/i);
  if (calledMatch) {
    const appName = calledMatch[1].trim();
    const appDescription = text;
    return { appName, appDescription, genre: "General" };
  }

  // Try "X app" or "an app X"
  const appMatch = text.match(/(?:an?\s+)?(\w+(?:\s+\w+)?)\s+app\b/i);
  if (appMatch) {
    const appName = appMatch[1].trim();
    return { appName, appDescription: text, genre: "General" };
  }

  // Fallback: use first few words as app name
  const words = text.split(/\s+/).slice(0, 3).join(" ");
  return {
    appName: words || "App",
    appDescription: text || "A mobile application",
    genre: "General",
  };
}

/**
 * Check if the current state represents a refinement (results exist, no new image, text entered).
 * Also considers tree state — if there's a tree with succeeded results, that counts.
 */
export function isRefinement(state: WorkspaceState): boolean {
  const hasResults = state.results.some((r) => r.status === "succeeded" && r.imageUrl);
  const hasTreeResults = state.tree.some((n) =>
    n.results.some((r) => r.status === "succeeded" && r.imageUrl)
  );
  return !state.attachedImage && (hasResults || hasTreeResults) && state.inputText.trim().length > 0;
}
