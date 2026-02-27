"use client";

import { useState, useEffect, useCallback } from "react";
import type { HistoryItem } from "@/lib/types";
import { loadHistory, saveHistory } from "@/lib/storage";

export function useHistory() {
  const [history, setHistory] = useState<HistoryItem[]>([]);

  useEffect(() => {
    setHistory(loadHistory());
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
    },
    [history, persist]
  );

  const toggleFavorite = useCallback(
    (id: string) => {
      persist(
        history.map((i) =>
          i.id === id ? { ...i, favorite: !i.favorite } : i
        )
      );
    },
    [history, persist]
  );

  const updateLabel = useCallback(
    (id: string, label: string) => {
      persist(
        history.map((i) => (i.id === id ? { ...i, label } : i))
      );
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
    addToHistory,
    deleteFromHistory,
    toggleFavorite,
    updateLabel,
    updateHistoryItem,
    clearHistory,
  };
}
