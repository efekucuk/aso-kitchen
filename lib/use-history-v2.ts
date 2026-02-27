"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import type { HistoryItem } from "@/lib/types";
import { loadHistory, saveHistory } from "@/lib/storage";

/**
 * Server-synced history hook.
 * - Fetches from /api/history on mount
 * - Falls back to localStorage for offline/immediate display
 * - Runs one-time migration from localStorage → DB
 */
export function useHistoryV2() {
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [loading, setLoading] = useState(true);
  const hasMigrated = useRef(false);

  // Fetch server history on mount
  useEffect(() => {
    let canceled = false;

    async function fetchHistory() {
      try {
        const res = await fetch("/api/history?limit=100");
        if (!res.ok) throw new Error("Failed to fetch history");
        const data = await res.json();

        if (!canceled && data.items) {
          const serverItems: HistoryItem[] = data.items.map(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (item: any) => ({
              id: item.id,
              createdAt:
                typeof item.createdAt === "string"
                  ? new Date(item.createdAt).getTime()
                  : item.createdAt,
              mode: item.mode,
              tool: item.tool || "icons",
              input: item.input || {},
              results: (item.results || []).map(
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (r: any) => ({
                  imageUrl: r.imageUrl || "",
                  resolution: r.resolution || "1K",
                })
              ),
              label: item.label || "",
              favorite: item.favorite || false,
            })
          );

          setHistory(serverItems);
          saveHistory(serverItems); // Cache locally
        }
      } catch {
        // Use localStorage cache on failure
      } finally {
        if (!canceled) setLoading(false);
      }
    }

    fetchHistory();
    return () => {
      canceled = true;
    };
  }, []);

  // One-time migration from localStorage → DB
  useEffect(() => {
    if (hasMigrated.current) return;
    hasMigrated.current = true;

    const localItems = loadHistory();
    if (localItems.length === 0) return;

    // Check if migration already happened
    const migrationKey = "aso-kitchen:history-migrated";
    if (typeof window !== "undefined" && localStorage.getItem(migrationKey)) {
      return;
    }

    async function migrate() {
      try {
        const res = await fetch("/api/history/migrate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: localItems }),
        });

        if (res.ok) {
          localStorage.setItem(migrationKey, "true");
        }
      } catch {
        // Migration failed; will retry next session
      }
    }

    migrate();
  }, []);

  const persist = useCallback((items: HistoryItem[]) => {
    setHistory(items);
    saveHistory(items);
  }, []);

  const addToHistory = useCallback(
    (item: HistoryItem) => {
      persist([item, ...history]);
    },
    [history, persist]
  );

  const deleteFromHistory = useCallback(
    (id: string) => {
      persist(history.filter((i) => i.id !== id));

      // Also delete on server (best-effort)
      fetch(`/api/history/${id}`, { method: "DELETE" }).catch(() => {});
    },
    [history, persist]
  );

  const toggleFavorite = useCallback(
    (id: string) => {
      const item = history.find((i) => i.id === id);
      persist(
        history.map((i) =>
          i.id === id ? { ...i, favorite: !i.favorite } : i
        )
      );

      // Sync to server
      fetch(`/api/history/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ favorite: !item?.favorite }),
      }).catch(() => {});
    },
    [history, persist]
  );

  const updateLabel = useCallback(
    (id: string, label: string) => {
      persist(history.map((i) => (i.id === id ? { ...i, label } : i)));

      // Sync to server
      fetch(`/api/history/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label }),
      }).catch(() => {});
    },
    [history, persist]
  );

  const updateHistoryItem = useCallback(
    (id: string, updater: (item: HistoryItem) => HistoryItem) => {
      persist(history.map((i) => (i.id === id ? updater(i) : i)));
    },
    [history, persist]
  );

  const clearHistory = useCallback(() => {
    persist([]);
  }, [persist]);

  return {
    history,
    loading,
    addToHistory,
    deleteFromHistory,
    toggleFavorite,
    updateLabel,
    updateHistoryItem,
    clearHistory,
  };
}
