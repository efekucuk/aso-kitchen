const CACHE_PREFIX = "asokitchen:ref-cache";
const MAX_ITEMS = 10;
const MAX_SIZE_BYTES = 500 * 1024; // 500KB per item

interface CachedRefImage {
  url: string;
  label?: string;
  addedAt: number;
}

function cacheKey(userId?: string): string {
  return userId ? `${CACHE_PREFIX}:${userId}` : CACHE_PREFIX;
}

export function loadRefCache(userId?: string): CachedRefImage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(cacheKey(userId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addToRefCache(
  image: { url: string; label?: string },
  userId?: string
): void {
  if (typeof window === "undefined") return;

  // Skip if data URL exceeds size limit
  if (image.url.startsWith("data:") && image.url.length > MAX_SIZE_BYTES) {
    return;
  }

  try {
    let items = loadRefCache(userId);

    // Deduplicate by URL
    items = items.filter((i) => i.url !== image.url);

    // Add new item at the front
    items.unshift({ url: image.url, label: image.label, addedAt: Date.now() });

    // LRU eviction
    if (items.length > MAX_ITEMS) {
      items = items.slice(0, MAX_ITEMS);
    }

    localStorage.setItem(cacheKey(userId), JSON.stringify(items));
  } catch {
    // localStorage full — skip silently
  }
}

export function removeFromRefCache(url: string, userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    const items = loadRefCache(userId).filter((i) => i.url !== url);
    localStorage.setItem(cacheKey(userId), JSON.stringify(items));
  } catch {
    // skip
  }
}

export function clearRefCache(userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(cacheKey(userId));
  } catch {
    // skip
  }
}
