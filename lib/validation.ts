// Constants
export const MAX_BATCH_SIZE = 3;
export const MIN_BATCH_SIZE = 1;
export const MAX_PROMPT_LENGTH = 2000;
export const VALID_MODES = ["remix", "liveops", "create"] as const;
export const VALID_RESOLUTIONS = ["1K", "2K", "4K"] as const;
export const VALID_THEMES = [
  "halloween",
  "holiday",
  "newyear",
  "valentines",
  "stpatricks",
  "easter",
  "summer",
  "backtoschool",
  "thanksgiving",
  "worldcup",
  "lunar",
  "blackfriday",
  "anniversary",
] as const;

type ValidationResult =
  | { valid: true }
  | { valid: false; error: string };

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

/** Validate the body of a POST /api/generate request. */
export function validateGenerateRequest(body: unknown): ValidationResult {
  if (!body || typeof body !== "object") {
    return { valid: false, error: "Request body must be a JSON object." };
  }

  const b = body as Record<string, unknown>;

  // --- mode ---
  if (!VALID_MODES.includes(b.mode as (typeof VALID_MODES)[number])) {
    return {
      valid: false,
      error: `Invalid mode. Must be one of: ${VALID_MODES.join(", ")}.`,
    };
  }

  // --- batchSize ---
  if (b.batchSize !== undefined) {
    if (
      typeof b.batchSize !== "number" ||
      !Number.isInteger(b.batchSize) ||
      b.batchSize < MIN_BATCH_SIZE ||
      b.batchSize > MAX_BATCH_SIZE
    ) {
      return {
        valid: false,
        error: `Batch size must be an integer between ${MIN_BATCH_SIZE} and ${MAX_BATCH_SIZE}.`,
      };
    }
  }

  // --- prompt length ---
  if (b.prompt !== undefined) {
    if (typeof b.prompt !== "string") {
      return { valid: false, error: "Prompt must be a string." };
    }
    if (b.prompt.length > MAX_PROMPT_LENGTH) {
      return {
        valid: false,
        error: `Prompt must be ${MAX_PROMPT_LENGTH} characters or fewer.`,
      };
    }
  }

  // --- resolution ---
  if (b.resolution !== undefined) {
    if (
      !VALID_RESOLUTIONS.includes(
        b.resolution as (typeof VALID_RESOLUTIONS)[number]
      )
    ) {
      return {
        valid: false,
        error: `Invalid resolution. Must be one of: ${VALID_RESOLUTIONS.join(", ")}.`,
      };
    }
  }

  // --- imageUrl (when provided) ---
  if (b.imageUrl !== undefined && !isValidUrl(b.imageUrl)) {
    return { valid: false, error: "imageUrl must be a valid URL." };
  }

  // --- referenceImages (when provided) ---
  if (b.referenceImages !== undefined) {
    if (!Array.isArray(b.referenceImages)) {
      return { valid: false, error: "referenceImages must be an array." };
    }
    if (b.referenceImages.length > 3) {
      return { valid: false, error: "referenceImages must contain at most 3 items." };
    }
    for (const ref of b.referenceImages) {
      if (!isValidUrl(ref)) {
        return { valid: false, error: "Each referenceImage must be a valid URL." };
      }
    }
  }

  // --- Mode-specific checks ---
  const mode = b.mode as (typeof VALID_MODES)[number];

  if (mode === "remix") {
    if (!isNonEmptyString(b.prompt)) {
      return { valid: false, error: "Remix mode requires a prompt." };
    }
    if (!isValidUrl(b.imageUrl)) {
      return {
        valid: false,
        error: "Remix mode requires a valid imageUrl of the source icon.",
      };
    }
  }

  if (mode === "liveops") {
    if (
      !VALID_THEMES.includes(b.theme as (typeof VALID_THEMES)[number])
    ) {
      return {
        valid: false,
        error: `LiveOps mode requires a valid theme. Must be one of: ${VALID_THEMES.join(", ")}.`,
      };
    }
    if (!isValidUrl(b.imageUrl)) {
      return {
        valid: false,
        error: "LiveOps mode requires a valid imageUrl of the source icon.",
      };
    }
  }

  if (mode === "create") {
    if (!isNonEmptyString(b.appName)) {
      return { valid: false, error: "Create mode requires an appName." };
    }
    if (!isNonEmptyString(b.appDescription)) {
      return {
        valid: false,
        error: "Create mode requires an appDescription.",
      };
    }
  }

  return { valid: true };
}

/** Validate the body of a POST /api/upscale request. */
export function validateUpscaleRequest(body: unknown): ValidationResult {
  if (!body || typeof body !== "object") {
    return { valid: false, error: "Request body must be a JSON object." };
  }

  const b = body as Record<string, unknown>;

  if (!isValidUrl(b.imageUrl)) {
    return { valid: false, error: "imageUrl must be a valid URL." };
  }

  if (
    !VALID_RESOLUTIONS.includes(
      b.resolution as (typeof VALID_RESOLUTIONS)[number]
    )
  ) {
    return {
      valid: false,
      error: `Invalid resolution. Must be one of: ${VALID_RESOLUTIONS.join(", ")}.`,
    };
  }

  return { valid: true };
}

/** Check whether a string looks like a valid Apple App Store URL with an app ID. */
export function isValidAppStoreUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const isAppleHost =
      parsed.hostname === "apps.apple.com" ||
      parsed.hostname.endsWith(".apps.apple.com") ||
      parsed.hostname === "itunes.apple.com" ||
      parsed.hostname.endsWith(".itunes.apple.com");

    if (!isAppleHost) return false;

    // The URL path or query should contain an id like "id123456789"
    return /id\d{4,}/.test(parsed.pathname + parsed.search);
  } catch {
    return false;
  }
}
