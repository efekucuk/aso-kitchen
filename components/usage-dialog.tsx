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
import { Switch } from "@/components/ui/switch";
import {
  ArrowUpRight,
  CalendarDays,
  Loader2,
  ExternalLink,
  Check,
  AlertTriangle,
  Undo2,
} from "lucide-react";
import { PLAN_DISPLAY, TOPUP_TIERS } from "@/lib/cost-config";
import { cn } from "@/lib/utils";

interface UsageData {
  plan: string;
  subscription: {
    status: string;
    billingInterval: "monthly" | "yearly";
    currentPeriodEnd: string;
  } | null;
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
  outOfCredits?: boolean;
}

type UrgencyLevel = "normal" | "warning" | "critical" | "empty";

function getUrgency(remaining: number, monthly: number): UrgencyLevel {
  if (remaining <= 0) return "empty";
  const pct = remaining / monthly;
  if (pct < 0.1) return "critical";
  if (pct < 0.3) return "warning";
  return "normal";
}

const urgencyProgressColor: Record<UrgencyLevel, string> = {
  normal: "[&>div]:bg-primary",
  warning: "[&>div]:bg-amber-500",
  critical: "[&>div]:bg-red-500",
  empty: "[&>div]:bg-red-500 [&>div]:animate-pulse",
};

function PlanCard({
  plan,
  yearly,
  popular,
  onUpgrade,
  loading,
}: {
  plan: typeof PLAN_DISPLAY.pro | typeof PLAN_DISPLAY.studio;
  yearly: boolean;
  popular?: boolean;
  onUpgrade: () => void;
  loading: boolean;
}) {
  const price = yearly ? plan.yearlyPerMonth : plan.monthly;
  const originalPrice = yearly ? plan.monthly : null;

  return (
    <div
      className={cn(
        "rounded-lg border p-4 flex flex-col flex-1 min-w-0",
        popular ? "border-primary" : "border-border"
      )}
    >
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold">{plan.name}</span>
        {popular && (
          <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px]">
            Most Popular
          </Badge>
        )}
      </div>
      <div className="flex items-baseline gap-1.5 mt-3">
        <span className="text-2xl font-bold">
          ${price.toFixed(price % 1 === 0 ? 0 : 2)}
        </span>
        <span className="text-xs text-muted-foreground">/mo</span>
        {originalPrice && (
          <span className="text-xs text-muted-foreground line-through ml-1">
            ${originalPrice}
          </span>
        )}
      </div>
      <ul className="space-y-1.5 mt-3 flex-1">
        {plan.features.map((f) => (
          <li key={f} className="flex items-start gap-2 text-xs text-muted-foreground">
            <Check className="h-3.5 w-3.5 mt-0.5 text-primary shrink-0" />
            {f}
          </li>
        ))}
      </ul>
      <Button
        size="sm"
        className="w-full mt-3"
        onClick={onUpgrade}
        disabled={loading}
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
        ) : (
          <ArrowUpRight className="h-3.5 w-3.5 mr-1.5" />
        )}
        Upgrade to {plan.name}
      </Button>
    </div>
  );
}

function TopupGrid({
  urgency,
  topupLoading,
  onTopup,
}: {
  urgency: UrgencyLevel;
  topupLoading: string | null;
  onTopup: (tier: string) => void;
}) {
  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">Buy Credits</span>
      <div className="grid grid-cols-3 gap-2">
        {TOPUP_TIERS.map((t) => (
          <button
            key={t.tier}
            onClick={() => onTopup(t.tier)}
            disabled={topupLoading !== null}
            className={cn(
              "relative rounded-lg border p-3 text-center transition-colors hover:bg-accent/50 disabled:opacity-50",
              urgency === "empty" && t.tier === "topup_60"
                ? "border-primary"
                : "border-border",
            )}
          >
            {"badge" in t && t.badge && (
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 bg-primary/10 text-primary border border-primary/20 rounded-full px-1.5 py-px text-[9px] font-medium whitespace-nowrap">
                {t.badge}
              </span>
            )}
            {topupLoading === t.tier ? (
              <Loader2 className="h-4 w-4 animate-spin mx-auto mb-1" />
            ) : (
              <span className="text-lg font-bold">{t.credits}</span>
            )}
            <p className="text-[10px] text-muted-foreground">credits</p>
            <p className="text-xs font-medium mt-1">${t.price}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

export function UsageDialog({ open, onOpenChange, outOfCredits }: UsageDialogProps) {
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(false);
  const [upgradeLoading, setUpgradeLoading] = useState<string | null>(null);
  const [topupLoading, setTopupLoading] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [reactivateLoading, setReactivateLoading] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [switchLoading, setSwitchLoading] = useState(false);
  const [yearly, setYearly] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setCancelConfirm(false);
    fetch("/api/usage")
      .then((r) => r.json())
      .then((data) => setUsage(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  const handleUpgrade = async (plan: "pro" | "studio") => {
    const interval = yearly ? "yearly" : "monthly";
    setUpgradeLoading(plan);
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
      setUpgradeLoading(null);
    }
  };

  const handleTopup = async (tier: string) => {
    setTopupLoading(tier);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "topup", tier }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } catch {
      // Error handling
    } finally {
      setTopupLoading(null);
    }
  };

  const handleCancelConfirm = async () => {
    setCancelLoading(true);
    try {
      const res = await fetch("/api/stripe/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const refreshed = await fetch("/api/usage").then(r => r.json());
        setUsage(refreshed);
        setCancelConfirm(false);
      }
    } catch {
      // Error handling
    } finally {
      setCancelLoading(false);
    }
  };

  const handleReactivate = async () => {
    setReactivateLoading(true);
    try {
      const res = await fetch("/api/stripe/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reactivate" }),
      });
      if (res.ok) {
        const refreshed = await fetch("/api/usage").then(r => r.json());
        setUsage(refreshed);
      }
    } catch {
      // Error handling
    } finally {
      setReactivateLoading(false);
    }
  };

  const handleSwitchInterval = async (interval: "monthly" | "yearly") => {
    setSwitchLoading(true);
    try {
      const res = await fetch("/api/stripe/switch-interval", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interval }),
      });
      if (res.ok) {
        const refreshed = await fetch("/api/usage").then(r => r.json());
        setUsage(refreshed);
      }
    } catch {
      // Error handling
    } finally {
      setSwitchLoading(false);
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
  const remaining = credits?.remaining ?? 0;
  const monthlyCredits = credits?.monthlyCredits ?? 1;
  const usedPct = credits
    ? Math.max(0, Math.min(100, ((credits.monthlyUsed) / monthlyCredits) * 100))
    : 0;
  const urgency = credits ? getUrgency(remaining, monthlyCredits) : "normal";

  const resetDate = credits
    ? new Date(credits.cycleResetAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";

  const periodEndDate = usage?.subscription?.currentPeriodEnd
    ? new Date(usage.subscription.currentPeriodEnd).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const plan = usage?.plan || "free";
  const isPro = plan === "pro";
  const isStudio = plan === "studio";
  const isFree = plan === "free";
  const isCanceling = usage?.subscription?.status === "canceling";
  const isMonthly = usage?.subscription?.billingInterval === "monthly";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("sm:max-w-md", isFree && "sm:max-w-lg")}>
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
          <div className="space-y-5">
            {/* Out-of-credits banner */}
            {outOfCredits && (
              <div className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/5 p-3">
                <AlertTriangle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-red-400">
                    Your icon couldn&apos;t be generated
                  </p>
                  <p className="text-xs text-muted-foreground">
                    You&apos;ve used all your credits this month.{" "}
                    {isFree
                      ? "Upgrade to keep creating."
                      : "Top up to continue."}
                  </p>
                </div>
              </div>
            )}

            {/* Credit progress */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Credits</span>
                <span
                  className={cn(
                    "text-xs",
                    urgency === "normal" && "text-muted-foreground",
                    urgency === "warning" && "text-amber-500",
                    urgency === "critical" && "text-red-500",
                    urgency === "empty" && "text-red-500 font-medium"
                  )}
                >
                  {remaining} remaining
                  {credits && credits.bonusCredits > 0 && (
                    <span className="ml-1 text-primary">
                      (+{credits.bonusCredits} bonus)
                    </span>
                  )}
                </span>
              </div>
              <Progress
                value={usedPct}
                className={cn("h-2", urgencyProgressColor[urgency])}
              />
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {credits?.monthlyUsed ?? 0} / {monthlyCredits} used this
                  month
                </span>
                <span className="flex items-center gap-1">
                  <CalendarDays className="h-3 w-3" />
                  Resets {resetDate}
                </span>
              </div>
            </div>

            {/* ─── FREE USERS ─── */}
            {isFree && (
              <>
                <div className="flex items-center justify-center gap-2">
                  <span
                    className={cn(
                      "text-xs",
                      !yearly ? "text-foreground font-medium" : "text-muted-foreground"
                    )}
                  >
                    Monthly
                  </span>
                  <Switch
                    size="sm"
                    checked={yearly}
                    onCheckedChange={setYearly}
                  />
                  <span
                    className={cn(
                      "text-xs",
                      yearly ? "text-foreground font-medium" : "text-muted-foreground"
                    )}
                  >
                    Yearly
                  </span>
                  <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px]">
                    Save 17%
                  </Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <PlanCard
                    plan={PLAN_DISPLAY.pro}
                    yearly={yearly}
                    popular
                    onUpgrade={() => handleUpgrade("pro")}
                    loading={upgradeLoading === "pro"}
                  />
                  <PlanCard
                    plan={PLAN_DISPLAY.studio}
                    yearly={yearly}
                    onUpgrade={() => handleUpgrade("studio")}
                    loading={upgradeLoading === "studio"}
                  />
                </div>
              </>
            )}

            {/* ─── PAID USERS (active) ─── */}
            {!isFree && !isCanceling && (
              <div className="space-y-3">
                {/* Cancel confirm flow */}
                {cancelConfirm ? (
                  <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4 space-y-3">
                    <p className="text-sm font-medium">Cancel your {isPro ? "Pro" : "Studio"} plan?</p>
                    <p className="text-xs text-muted-foreground">
                      You&apos;ll lose access to:
                    </p>
                    <ul className="space-y-1">
                      <li className="text-xs text-muted-foreground flex items-center gap-2">
                        <span className="text-red-400">-</span>
                        {isPro ? "75" : "200"} monthly credits (back to 10)
                      </li>
                      <li className="text-xs text-muted-foreground flex items-center gap-2">
                        <span className="text-red-400">-</span>
                        All seasonal themes
                      </li>
                      <li className="text-xs text-muted-foreground flex items-center gap-2">
                        <span className="text-red-400">-</span>
                        Unlimited history
                      </li>
                      {isStudio && (
                        <li className="text-xs text-muted-foreground flex items-center gap-2">
                          <span className="text-red-400">-</span>
                          API access
                        </li>
                      )}
                    </ul>
                    <p className="text-[11px] text-muted-foreground">
                      You keep full access until {periodEndDate || "your billing period ends"}. Bonus credits are kept.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => setCancelConfirm(false)}
                      >
                        Keep my plan
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 text-red-400 border-red-500/20 hover:bg-red-500/10 hover:text-red-400"
                        onClick={handleCancelConfirm}
                        disabled={cancelLoading}
                      >
                        {cancelLoading ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : null}
                        Yes, cancel
                      </Button>
                    </div>
                    {/* Studio users: offer downgrade as middle option */}
                    {isStudio && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full text-xs text-muted-foreground"
                        onClick={() => {
                          setCancelConfirm(false);
                          handleUpgrade("pro");
                        }}
                        disabled={upgradeLoading === "pro"}
                      >
                        Or downgrade to Pro ($19/mo) instead
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Current plan card */}
                    <div className="rounded-lg border border-border p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">
                          {isPro ? "Pro" : "Studio"} Plan
                        </span>
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          Current
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {monthlyCredits} credits per month
                        {usage?.subscription?.billingInterval === "yearly"
                          ? " (yearly billing)"
                          : " (monthly billing)"}
                      </p>
                      <button
                        onClick={() => setCancelConfirm(true)}
                        className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2 decoration-muted-foreground/30 transition-colors"
                      >
                        Cancel plan
                      </button>
                    </div>

                    {/* Pro → Studio upsell */}
                    {isPro && !cancelConfirm && (
                      <div className="rounded-lg border border-border p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">
                            Upgrade to Studio
                          </span>
                          <Badge variant="outline" className="text-[10px] text-primary border-primary/20">
                            +125 credits
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Everything in Pro, plus:
                        </p>
                        <ul className="space-y-1.5">
                          {PLAN_DISPLAY.studio.extraVsPro.map((f) => (
                            <li
                              key={f}
                              className="flex items-start gap-2 text-xs text-muted-foreground"
                            >
                              <Check className="h-3.5 w-3.5 mt-0.5 text-primary shrink-0" />
                              {f}
                            </li>
                          ))}
                        </ul>
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => handleUpgrade("studio")}
                          disabled={upgradeLoading === "studio"}
                        >
                          {upgradeLoading === "studio" ? (
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5 mr-1.5" />
                          )}
                          Upgrade — $
                          {usage?.subscription?.billingInterval === "yearly"
                            ? `${PLAN_DISPLAY.studio.yearlyPerMonth}/mo`
                            : `${PLAN_DISPLAY.studio.monthly}/mo`}
                        </Button>
                      </div>
                    )}

                    {/* Yearly savings nudge for monthly subscribers */}
                    {isMonthly && !cancelConfirm && (
                      <button
                        onClick={() => handleSwitchInterval("yearly")}
                        disabled={switchLoading}
                        className="w-full rounded-lg border border-dashed border-primary/20 p-2.5 text-center hover:bg-primary/5 transition-colors disabled:opacity-50"
                      >
                        <p className="text-xs text-muted-foreground">
                          {switchLoading ? (
                            <span className="inline-flex items-center gap-1.5">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Switching...
                            </span>
                          ) : (
                            <>
                              Switch to yearly and save{" "}
                              <span className="text-primary font-medium">
                                ${isPro ? "38" : "78"}/yr
                              </span>
                            </>
                          )}
                        </p>
                      </button>
                    )}
                  </>
                )}

                {/* Top-ups (always visible for paid users, even during cancel confirm) */}
                {!cancelConfirm && (
                  <TopupGrid urgency={urgency} topupLoading={topupLoading} onTopup={handleTopup} />
                )}

                {/* Manage billing */}
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-muted-foreground"
                  onClick={handlePortal}
                  disabled={portalLoading}
                >
                  {portalLoading ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Invoice & Payment Methods
                </Button>
              </div>
            )}

            {/* ─── PAID USERS (canceling) ─── */}
            {!isFree && isCanceling && (
              <div className="space-y-3">
                {/* Canceling state card with reactivate */}
                <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">
                      {isPro ? "Pro" : "Studio"} Plan
                    </span>
                    <Badge variant="outline" className="text-[10px] text-amber-500 border-amber-500/20">
                      Canceling
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Your plan ends <span className="text-foreground font-medium">{periodEndDate}</span>.
                    You have full access until then.
                  </p>
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={handleReactivate}
                    disabled={reactivateLoading}
                  >
                    {reactivateLoading ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <Undo2 className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Keep my plan
                  </Button>
                </div>

                {/* Top-ups still available — bonus credits survive cancellation */}
                <TopupGrid urgency={urgency} topupLoading={topupLoading} onTopup={handleTopup} />

                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-muted-foreground"
                  onClick={handlePortal}
                  disabled={portalLoading}
                >
                  {portalLoading ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Invoice & Payment Methods
                </Button>
              </div>
            )}

            {/* Recent generations */}
            {usage?.recentGenerations &&
              usage.recentGenerations.length > 0 && (
                <details className="group">
                  <summary className="text-sm font-medium cursor-pointer select-none text-muted-foreground hover:text-foreground transition-colors">
                    Recent Generations
                  </summary>
                  <div className="mt-2 rounded-lg border border-border divide-y divide-border">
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
                            {new Date(item.createdAt).toLocaleDateString(
                              "en-US",
                              {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              }
                            )}
                          </span>
                        </div>
                        <Badge
                          variant="outline"
                          className="text-[10px] shrink-0 ml-2"
                        >
                          {item.creditsCost} credit
                          {item.creditsCost !== 1 ? "s" : ""}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </details>
              )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
