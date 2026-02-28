import type { HistoryItem } from "@/lib/types";

const UNSCOPED_HISTORY_KEY = "asokitchen:history";
const OLD_HISTORY_KEY = "iconforge:history";
const MAX_ITEMS = 200;
const STORAGE_CLEANUP_KEY = "asokitchen:cleanup-v1";

function historyKey(userId?: string): string {
  return userId ? `asokitchen:history:${userId}` : UNSCOPED_HISTORY_KEY;
}

/** R2 URLs/keys are permanent; Replicate delivery URLs expire. Only keep R2. */
function isValidImageUrl(url: string): boolean {
  if (!url) return false;
  // R2 object keys (new format)
  if (url.startsWith("generations/")) return true;
  // R2 presigned URLs
  if (url.includes(".r2.cloudflarestorage.com/")) return true;
  // Legacy R2 public URLs
  if (url.includes(".r2.dev/")) return true;
  // data: URIs (thumbnails) are ok
  if (url.startsWith("data:")) return true;
  return false;
}

/**
 * One-time nuke of all pre-R2 localStorage history.
 * Runs once per browser, removes all asokitchen:history* and legacy keys.
 */
function runCleanupOnce() {
  if (typeof window === "undefined") return;
  if (localStorage.getItem(STORAGE_CLEANUP_KEY)) return;

  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (
      key &&
      (key.startsWith("asokitchen:history") ||
        key.startsWith("iconforge:history") ||
        key.startsWith("aso-kitchen:history"))
    ) {
      keysToRemove.push(key);
    }
  }
  for (const key of keysToRemove) {
    localStorage.removeItem(key);
  }

  localStorage.setItem(STORAGE_CLEANUP_KEY, "true");
}

export function loadHistory(userId?: string): HistoryItem[] {
  if (typeof window === "undefined") return [];

  // One-time cleanup of stale dev data
  runCleanupOnce();

  try {
    const key = historyKey(userId);
    const raw = localStorage.getItem(key);
    if (raw) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return JSON.parse(raw)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((item: any) => ({
          ...item,
          tool: item.tool || "icons",
          pinned: item.pinned ?? item.favorite ?? false,
          results: (item.results || []).filter(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (r: any) => isValidImageUrl(r.imageUrl)
          ),
        }))
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .filter((item: any) => item.results.length > 0);
    }

    // If user-scoped key has no data, don't fall back to unscoped key
    // (that may belong to a different user)
    if (userId) return [];

    // Migrate from old key (only for unscoped reads)
    const oldRaw = localStorage.getItem(OLD_HISTORY_KEY);
    if (oldRaw) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const items = JSON.parse(oldRaw).map((item: any) => ({
        ...item,
        tool: item.tool || "icons",
        pinned: item.pinned ?? item.favorite ?? false,
      }));
      localStorage.setItem(key, JSON.stringify(items));
      localStorage.removeItem(OLD_HISTORY_KEY);
      return items;
    }

    return [];
  } catch {
    return [];
  }
}

export function saveHistory(items: HistoryItem[], userId?: string): void {
  if (typeof window === "undefined") return;
  const key = historyKey(userId);
  // Cap: evict oldest non-pinned items first
  let capped = items;
  if (capped.length > MAX_ITEMS) {
    const pinned = capped.filter((i) => i.pinned);
    const rest = capped.filter((i) => !i.pinned);
    capped = [...pinned, ...rest].slice(0, MAX_ITEMS);
  }
  try {
    localStorage.setItem(key, JSON.stringify(capped));
  } catch {
    // localStorage full — evict more aggressively
    try {
      localStorage.setItem(
        key,
        JSON.stringify(capped.slice(0, MAX_ITEMS / 2))
      );
    } catch {
      // give up silently
    }
  }
}

/** Truncate text to a max length, breaking on a word boundary. */
function truncateOnWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const truncated = text.slice(0, max);
  const lastSpace = truncated.lastIndexOf(" ");
  return lastSpace > max * 0.4 ? truncated.slice(0, lastSpace) : truncated;
}

/** Clean up a prompt into a concise sidebar label. */
function promptToLabel(prompt: string): string {
  // Take first sentence / clause only
  const first = prompt.split(/[.!?\n]/)[0].trim();
  // Strip leading filler words
  const cleaned = first.replace(
    /^(please\s+|can you\s+|i want\s+|make\s+it\s+|i need\s+|create\s+|generate\s+|design\s+)/i,
    ""
  );
  const label = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return truncateOnWord(label, 35);
}

export function generateItemLabel(item: HistoryItem): string {
  // Prefer app name — it's already short
  if (item.input.appName) {
    return truncateOnWord(item.input.appName, 35);
  }
  if (item.mode === "liveops" && item.input.theme) {
    const themeLabels: Record<string, string> = {
      holiday: "Holiday",
      halloween: "Halloween",
      valentines: "Valentine's",
      summer: "Summer",
      newyear: "New Year",
      stpatricks: "St. Patrick's",
      easter: "Easter",
      backtoschool: "Back to School",
      thanksgiving: "Thanksgiving",
      worldcup: "World Cup",
      lunar: "Lunar New Year",
      blackfriday: "Black Friday",
      anniversary: "Anniversary",
    };
    return `${themeLabels[item.input.theme] || item.input.theme} Pack`;
  }
  if (item.input.prompt) {
    return promptToLabel(item.input.prompt);
  }
  return "Generation";
}

export function groupHistoryByDate(
  items: HistoryItem[]
): { label: string; items: HistoryItem[] }[] {
  const pinned = items.filter((i) => i.pinned);
  const unpinned = items.filter((i) => !i.pinned);

  const now = new Date();
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const yesterdayStart = todayStart - 86400000;
  const weekStart = todayStart - 6 * 86400000;

  const groups: Record<string, HistoryItem[]> = {
    Today: [],
    Yesterday: [],
    "This Week": [],
    Older: [],
  };

  for (const item of unpinned) {
    if (item.createdAt >= todayStart) {
      groups["Today"].push(item);
    } else if (item.createdAt >= yesterdayStart) {
      groups["Yesterday"].push(item);
    } else if (item.createdAt >= weekStart) {
      groups["This Week"].push(item);
    } else {
      groups["Older"].push(item);
    }
  }

  const result: { label: string; items: HistoryItem[] }[] = [];

  if (pinned.length > 0) {
    result.push({ label: "Pinned", items: pinned });
  }

  for (const [label, groupItems] of Object.entries(groups)) {
    if (groupItems.length > 0) {
      result.push({ label, items: groupItems });
    }
  }

  return result;
}

export async function generateThumbnail(imageUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("No canvas context"));
        return;
      }
      ctx.drawImage(img, 0, 0, 64, 64);
      resolve(canvas.toDataURL("image/jpeg", 0.6));
    };
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = imageUrl;
  });
}
