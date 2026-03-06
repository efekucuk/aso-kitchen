"use client";

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";

interface UsageData {
  remaining: number;
  monthlyCredits: number;
  monthlyUsed: number;
  bonusCredits: number;
  plan: string;
  billingInterval: "monthly" | "yearly" | null;
  currentPeriodEnd: string | null;
  generationDisabled: string | null;
}

interface UsageContextValue {
  usage: UsageData | null;
  loading: boolean;
  refreshUsage: () => void;
}

const UsageContext = createContext<UsageContextValue | null>(null);

export function UsageProvider({ children }: { children: ReactNode }) {
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUsage = useCallback(() => {
    setLoading(true);
    fetch("/api/usage")
      .then((r) => r.json())
      .then((data) => {
        if (data.credits) {
          setUsage({
            remaining: data.credits.remaining,
            monthlyCredits: data.credits.monthlyCredits,
            monthlyUsed: data.credits.monthlyUsed,
            bonusCredits: data.credits.bonusCredits,
            plan: data.plan || "free",
            billingInterval: data.subscription?.billingInterval || null,
            currentPeriodEnd: data.subscription?.currentPeriodEnd || null,
            generationDisabled: data.generationDisabled || null,
          });
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchUsage();
    // eslint-disable-next-line react-hooks/set-state-in-effect
  }, [fetchUsage]);

  return (
    <UsageContext value={{ usage, loading, refreshUsage: fetchUsage }}>
      {children}
    </UsageContext>
  );
}

export function useUsage(): UsageContextValue {
  const ctx = useContext(UsageContext);
  if (!ctx) {
    throw new Error("useUsage must be used within a UsageProvider");
  }
  return ctx;
}
