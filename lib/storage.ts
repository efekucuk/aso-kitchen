import type { HistoryItem } from "@/lib/types";

const HISTORY_KEY = "asokitchen:history";
const OLD_HISTORY_KEY = "iconforge:history";
const MAX_ITEMS = 200;

export function loadHistory(): HistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (raw) return JSON.parse(raw);

    // Migrate from old key
    const oldRaw = localStorage.getItem(OLD_HISTORY_KEY);
    if (oldRaw) {
      const items = JSON.parse(oldRaw).map((item: HistoryItem) => ({
        ...item,
        tool: item.tool || "icons",
      }));
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
      localStorage.removeItem(OLD_HISTORY_KEY);
      return items;
    }

    return [];
  } catch {
    return [];
  }
}

export function saveHistory(items: HistoryItem[]): void {
  if (typeof window === "undefined") return;
  // Cap: evict oldest non-favorited items first
  let capped = items;
  if (capped.length > MAX_ITEMS) {
    const favorites = capped.filter((i) => i.favorite);
    const rest = capped.filter((i) => !i.favorite);
    capped = [...favorites, ...rest].slice(0, MAX_ITEMS);
  }
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(capped));
  } catch {
    // localStorage full — evict more aggressively
    try {
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(capped.slice(0, MAX_ITEMS / 2))
      );
    } catch {
      // give up silently
    }
  }
}

export function generateItemLabel(item: HistoryItem): string {
  if (item.input.prompt) {
    return item.input.prompt.slice(0, 50);
  }
  if (item.mode === "liveops" && item.input.theme) {
    const themeLabels: Record<string, string> = {
      holiday: "Holiday",
      halloween: "Halloween",
      valentines: "Valentine's",
      summer: "Summer",
      newyear: "New Year",
    };
    return `${themeLabels[item.input.theme] || item.input.theme} Pack`;
  }
  if (item.input.appName) {
    return item.input.appName;
  }
  return "Generation";
}

export function groupHistoryByDate(
  items: HistoryItem[]
): { label: string; items: HistoryItem[] }[] {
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

  for (const item of items) {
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

  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({ label, items }));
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
