"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sparkles, ArrowUpRight, CalendarDays, Loader2, ShoppingCart, ExternalLink } from "lucide-react";

interface UsageData {
  plan: string;
  credits: {
    monthlyCredits: number;
    monthlyUsed: number;
    bonusCredits: number;
    remaining: number;
    cycleResetAt: string;
  };
  recentGenerations: {
    id: string;
    mode: string;
    label: string;
    creditsCost: number;
    createdAt: string;
  }[];
}

interface UsageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UsageDialog({ open, onOpenChange }: UsageDialogProps) {
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(false);
  const [upgradeLoading, setUpgradeLoading] = useState(false);
  const [topupLoading, setTopupLoading] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetch("/api/usage")
      .then((r) => r.json())
      .then((data) => setUsage(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  const handleUpgrade = async (plan: "pro" | "studio", interval: "monthly" | "yearly") => {
    setUpgradeLoading(true);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "subscription", plan, interval }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } catch {
      // Error handling
    } finally {
      setUpgradeLoading(false);
    }
  };

  const handleTopup = async () => {
    setTopupLoading(true);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "topup" }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } catch {
      // Error handling
    } finally {
      setTopupLoading(false);
    }
  };

  const handlePortal = async () => {
    setPortalLoading(true);
    try {
      const res = await fetch("/api/stripe/portal", { method: "POST" });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } catch {
      // Error handling
    } finally {
      setPortalLoading(false);
    }
  };

  const credits = usage?.credits;
  const usagePercent = credits
    ? (credits.monthlyUsed / credits.monthlyCredits) * 100
    : 0;
  const resetDate = credits
    ? new Date(credits.cycleResetAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";

  const planLabel =
    usage?.plan === "studio"
      ? "Studio"
      : usage?.plan === "pro"
      ? "Pro"
      : "Free";

  const isPaid = usage?.plan === "pro" || usage?.plan === "studio";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Usage & Billing</DialogTitle>
          <DialogDescription>
            Manage your plan and track credit usage.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Usage section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Credits</span>
                <span className="text-xs text-muted-foreground">
                  {credits?.remaining ?? 0} remaining
                  {credits && credits.bonusCredits > 0 && (
                    <span className="ml-1 text-primary">
                      (+{credits.bonusCredits} bonus)
                    </span>
                  )}
                </span>
              </div>
              <Progress value={Math.min(usagePercent, 100)} className="h-2" />
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {credits?.monthlyUsed ?? 0} / {credits?.monthlyCredits ?? 0}{" "}
                  used this month
                </span>
                <span className="flex items-center gap-1">
                  <CalendarDays className="h-3 w-3" />
                  Resets {resetDate}
                </span>
              </div>
            </div>

            {/* Plan section */}
            <div className="rounded-lg border border-border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">{planLabel} Plan</span>
                </div>
                <Badge variant="secondary" className="text-xs">
                  Current
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {credits?.monthlyCredits ?? 0} credits per month.
                {!isPaid &&
                  " Upgrade for more generations and higher resolution exports."}
              </p>

              {!isPaid ? (
                <div className="space-y-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => handleUpgrade("pro", "monthly")}
                    disabled={upgradeLoading}
                  >
                    {upgradeLoading ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <ArrowUpRight className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Upgrade to Pro — $19/mo
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => handleUpgrade("studio", "monthly")}
                    disabled={upgradeLoading}
                  >
                    {upgradeLoading ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <ArrowUpRight className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Upgrade to Studio — $39/mo
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={handleTopup}
                    disabled={topupLoading}
                  >
                    {topupLoading ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <ShoppingCart className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Buy 25 Credits — $5
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={handlePortal}
                    disabled={portalLoading}
                  >
                    {portalLoading ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Manage Billing
                  </Button>
                </div>
              )}
            </div>

            {/* Recent generations */}
            {usage?.recentGenerations && usage.recentGenerations.length > 0 && (
              <div className="space-y-2">
                <span className="text-sm font-medium">Recent Generations</span>
                <div className="rounded-lg border border-border divide-y divide-border">
                  {usage.recentGenerations.slice(0, 6).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between px-3 py-2"
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="text-xs font-medium truncate">
                          {item.label || item.mode}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(item.createdAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                      <Badge
                        variant="outline"
                        className="text-[10px] shrink-0 ml-2"
                      >
                        {item.creditsCost} credit{item.creditsCost !== 1 ? "s" : ""}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
