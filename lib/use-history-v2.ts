"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import type { HistoryItem, TreeNodeSnapshot, Resolution, Mode } from "@/lib/types";
import { loadHistory, saveHistory } from "@/lib/storage";

/**
 * Server-synced history hook.
 * - Fetches from /api/history on mount
 * - Falls back to localStorage for offline/immediate display (user-scoped)
 * - Runs one-time migration from localStorage → DB
 */
export function useHistoryV2() {
  const { data: session } = useSession();
  const userId = session?.user?.id;

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const hasMigrated = useRef(false);
  const initializedForUser = useRef<string | undefined>(undefined);

  // Load user-scoped localStorage cache when userId becomes available
  useEffect(() => {
    if (initializedForUser.current === userId) return;
    initializedForUser.current = userId;
    setHistory(loadHistory(userId));
  }, [userId]);

  // Fetch server history on mount
  useEffect(() => {
    let canceled = false;

    async function fetchHistory() {
      try {
        const res = await fetch("/api/history?limit=100");
        if (!res.ok) throw new Error("Failed to fetch history");
        const data = await res.json();

        if (!canceled && data.items) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const rawItems = data.items as any[];

          // Build a lookup of all generations by ID
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const genById = new Map<string, any>();
          for (const item of rawItems) {
            genById.set(item.id, item);
          }

          // Find root generation for any generation (walk up parentGenerationId)
          function findRootId(id: string): string {
            const item = genById.get(id);
            if (!item?.parentGenerationId || !genById.has(item.parentGenerationId)) {
              return id;
            }
            return findRootId(item.parentGenerationId);
          }

          // Group generations by their root ID → these form sessions
          const sessionMap = new Map<string, string[]>(); // rootId → [genId, ...]
          for (const item of rawItems) {
            const rootId = findRootId(item.id);
            const group = sessionMap.get(rootId) || [];
            group.push(item.id);
            sessionMap.set(rootId, group);
          }

          // Build HistoryItems from session groups
          const serverItems: HistoryItem[] = [];
          for (const [rootId, genIds] of sessionMap) {
            const rootGen = genById.get(rootId);
            if (!rootGen) continue;

            const rootCreatedAt =
              typeof rootGen.createdAt === "string"
                ? new Date(rootGen.createdAt).getTime()
                : rootGen.createdAt;

            // Build tree snapshots from all generations in this session
            const treeSnapshots: TreeNodeSnapshot[] = genIds
              .map((gid) => {
                const gen = genById.get(gid);
                if (!gen) return null;
                const results = (gen.results || [])
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  .filter((r: any) => r.imageUrl)
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  .map((r: any) => ({
                    imageUrl: r.imageUrl as string,
                    resolution: (r.resolution || "1K") as Resolution,
                  }));
                if (results.length === 0 && gen.status !== "processing") return null;

                const createdAt =
                  typeof gen.createdAt === "string"
                    ? new Date(gen.createdAt).getTime()
                    : gen.createdAt;

                return {
                  id: gen.id,
                  parentId: gen.parentGenerationId || null,
                  parentResultIndex: gen.parentResultIndex ?? null,
                  input: {
                    prompt: gen.input?.prompt,
                    sourceImageUrl: gen.input?.imageUrl,
                    theme: gen.input?.theme,
                    mode: (gen.mode || "create") as Mode,
                    batchSize: gen.input?.batchSize || 1,
                  },
                  results,
                  createdAt,
                } as TreeNodeSnapshot;
              })
              .filter(Boolean) as TreeNodeSnapshot[];

            // Skip sessions with no displayable nodes (no results AND not processing)
            const hasProcessing = genIds.some((gid) => genById.get(gid)?.status === "processing");
            if (treeSnapshots.length === 0 && !hasProcessing) continue;

            // Sort by createdAt so the tree renders in order
            treeSnapshots.sort((a, b) => a.createdAt - b.createdAt);

            // Use the latest leaf's results for sidebar thumbnails
            let leafResults: { imageUrl: string; resolution: Resolution }[] = [];
            if (treeSnapshots.length > 0) {
              const parentIds = new Set(treeSnapshots.map((s) => s.parentId).filter(Boolean));
              const leaves = treeSnapshots.filter((s) => !parentIds.has(s.id));
              const latestLeaf = leaves.reduce((latest, s) =>
                s.createdAt > latest.createdAt ? s : latest
              );
              leafResults = latestLeaf.results;
            }

            serverItems.push({
              id: rootId,
              createdAt: rootCreatedAt,
              mode: (rootGen.mode || "create") as Mode,
              tool: rootGen.tool || "icons",
              input: {
                ...(rootGen.input || {}),
                // DB stores "imageUrl" but HistoryItem expects "sourceImageUrl"
                sourceImageUrl: rootGen.input?.imageUrl || rootGen.input?.sourceImageUrl,
              },
              results: leafResults,
              label: rootGen.label || rootGen.input?.prompt?.slice(0, 50) || "Generating...",
              pinned: rootGen.favorite || false,
              tree: treeSnapshots.length > 1 ? treeSnapshots : undefined,
            });
          }

          // Sort sessions by most recent activity (latest generation in session)
          serverItems.sort((a, b) => {
            const aLatest = a.tree
              ? Math.max(...a.tree.map((s) => s.createdAt))
              : a.createdAt;
            const bLatest = b.tree
              ? Math.max(...b.tree.map((s) => s.createdAt))
              : b.createdAt;
            return bLatest - aLatest;
          });

          setHistory(serverItems);
          saveHistory(serverItems, userId);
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
  }, [userId]);

  // One-time migration from localStorage → DB (per user)
  useEffect(() => {
    if (!userId) return;
    if (hasMigrated.current) return;
    hasMigrated.current = true;

    // User-scoped migration flag
    const migrationKey = `aso-kitchen:history-migrated:${userId}`;
    if (typeof window !== "undefined" && localStorage.getItem(migrationKey)) {
      return;
    }

    // Only migrate from the legacy unscoped key
    const legacyRaw = localStorage.getItem("asokitchen:history");
    if (!legacyRaw) return;

    let localItems: HistoryItem[];
    try {
      localItems = JSON.parse(legacyRaw);
    } catch {
      return;
    }
    if (localItems.length === 0) return;

    async function migrate() {
      try {
        const res = await fetch("/api/history/migrate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: localItems }),
        });

        if (res.ok) {
          localStorage.setItem(migrationKey, "true");
          // Clear legacy unscoped key after successful migration
          localStorage.removeItem("asokitchen:history");
        }
      } catch {
        // Migration failed; will retry next session
      }
    }

    migrate();
  }, [userId]);

  const persist = useCallback(
    (items: HistoryItem[]) => {
      setHistory(items);
      saveHistory(items, userId);
    },
    [userId]
  );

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

  const togglePin = useCallback(
    (id: string) => {
      const item = history.find((i) => i.id === id);
      persist(
        history.map((i) =>
          i.id === id ? { ...i, pinned: !i.pinned } : i
        )
      );

      // Sync to server (DB column is still `favorite`)
      fetch(`/api/history/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ favorite: !item?.pinned }),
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
    togglePin,
    updateLabel,
    updateHistoryItem,
    clearHistory,
  };
}
