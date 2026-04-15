"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ArrowLeft, ChevronDown, ChevronRight } from "lucide-react";

interface UserDetail {
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
    plan: string;
    createdAt: string;
  };
  balance: {
    monthlyCredits: number;
    monthlyUsed: number;
    bonusCredits: number;
    cycleResetAt: string;
  } | null;
  subscription: {
    plan: string;
    billingInterval: string;
    status: string;
    stripeCustomerId: string | null;
    stripeSubscriptionId: string | null;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
  } | null;
  recentGenerations: {
    id: string;
    mode: string;
    status: string;
    creditsCost: number;
    createdAt: string;
    images: string[];
    prompt: string | null;
  }[];
  recentTransactions: {
    id: string;
    amount: number;
    type: string;
    description: string | null;
    createdAt: string;
  }[];
  totalGenerations: number;
}

const STATUS_COLORS: Record<string, string> = {
  succeeded: "bg-green-500/10 text-green-500",
  failed: "bg-red-500/10 text-red-500",
  processing: "bg-yellow-500/10 text-yellow-500",
  pending: "bg-muted text-muted-foreground",
  canceled: "bg-muted text-muted-foreground",
  active: "bg-green-500/10 text-green-500",
  past_due: "bg-red-500/10 text-red-500",
};

export default function AdminUserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<UserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const [showOverride, setShowOverride] = useState(false);
  const [editMonthlyUsed, setEditMonthlyUsed] = useState(0);
  const [editMonthlyCredits, setEditMonthlyCredits] = useState(0);
  const [editBonusCredits, setEditBonusCredits] = useState(0);
  const [expandedGen, setExpandedGen] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/admin/users/${id}`)
      .then((r) => r.json())
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (data?.balance) {
      setEditMonthlyUsed(data.balance.monthlyUsed);
      setEditMonthlyCredits(data.balance.monthlyCredits);
      setEditBonusCredits(data.balance.bonusCredits);
    }
  }, [data?.balance]);

  const refreshData = async () => {
    const refreshed = await fetch(`/api/admin/users/${id}`).then((r) =>
      r.json()
    );
    setData(refreshed);
    setReason("");
  };

  const handleAdjust = async (amount: number) => {
    if (!reason.trim()) {
      alert("Reason is required");
      return;
    }

    const confirmed = confirm(
      `Adjust bonus credits by ${amount > 0 ? "+" : ""}${amount} for ${data?.user.email}?\n\nReason: ${reason}`
    );
    if (!confirmed) return;

    setAdjusting(true);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adjustment: amount, reason: reason.trim() }),
      });

      if (res.ok) {
        await refreshData();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to adjust credits");
      }
    } catch {
      alert("Failed to adjust credits");
    } finally {
      setAdjusting(false);
    }
  };

  const handleSetCredits = async () => {
    if (!reason.trim()) {
      alert("Reason is required");
      return;
    }

    const changes: Record<string, number> = {};
    if (data?.balance) {
      if (editMonthlyCredits !== data.balance.monthlyCredits)
        changes.monthlyCredits = editMonthlyCredits;
      if (editMonthlyUsed !== data.balance.monthlyUsed)
        changes.monthlyUsed = editMonthlyUsed;
      if (editBonusCredits !== data.balance.bonusCredits)
        changes.bonusCredits = editBonusCredits;
    }

    if (Object.keys(changes).length === 0) return;

    const confirmed = confirm(
      `Set credits for ${data?.user.email}?\n\n${Object.entries(changes)
        .map(([k, v]) => `${k}: ${v}`)
        .join("\n")}\n\nReason: ${reason}`
    );
    if (!confirmed) return;

    setAdjusting(true);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setCredits: changes, reason: reason.trim() }),
      });

      if (res.ok) {
        await refreshData();
        setShowOverride(false);
      } else {
        const err = await res.json();
        alert(err.error || "Failed to set credits");
      }
    } catch {
      alert("Failed to set credits");
    } finally {
      setAdjusting(false);
    }
  };

  const creditsDirty =
    data?.balance != null &&
    (editMonthlyUsed !== data.balance.monthlyUsed ||
      editMonthlyCredits !== data.balance.monthlyCredits ||
      editBonusCredits !== data.balance.bonusCredits);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-6 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      </div>
    );
  }

  if (!data?.user) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        User not found
      </div>
    );
  }

  const { user, balance, subscription, recentGenerations, recentTransactions, totalGenerations } =
    data;

  const remaining = balance
    ? balance.monthlyCredits - balance.monthlyUsed + balance.bonusCredits
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/admin/users">
            <ArrowLeft className="h-3 w-3 mr-1" />
            Users
          </Link>
        </Button>
      </div>

      {/* User info + Credit balance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">User Info</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4 mb-4">
              <Avatar className="h-12 w-12">
                {user.image ? (
                  <img
                    src={user.image}
                    alt=""
                    className="h-full w-full rounded-full"
                  />
                ) : (
                  <AvatarFallback className="bg-accent text-sm font-semibold">
                    {user.name?.[0]?.toUpperCase() || "?"}
                  </AvatarFallback>
                )}
              </Avatar>
              <div>
                <div className="font-medium">{user.name || "—"}</div>
                <div className="text-sm text-muted-foreground">{user.email}</div>
              </div>
              <Badge
                variant="outline"
                className={`ml-auto ${STATUS_COLORS[user.plan] || ""}`}
              >
                {user.plan}
              </Badge>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Joined</span>
                <span>{new Date(user.createdAt).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total Generations</span>
                <span className="tabular-nums">{totalGenerations}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">User ID</span>
                <span className="text-xs font-mono text-muted-foreground truncate max-w-[180px]">
                  {user.id}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Credit Balance</CardTitle>
            {balance && (
              <CardDescription className="text-xs">
                Resets {new Date(balance.cycleResetAt).toLocaleDateString()}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            {balance ? (
              <div className="space-y-4">
                {/* Read-only summary */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-lg border border-border p-2.5 text-center">
                    <div className="text-lg tabular-nums font-semibold">{remaining}</div>
                    <div className="text-[10px] text-muted-foreground">Remaining</div>
                  </div>
                  <div className="rounded-lg border border-border p-2.5 text-center">
                    <div className="text-lg tabular-nums font-semibold">
                      {balance.monthlyUsed}
                      <span className="text-xs text-muted-foreground font-normal">/{balance.monthlyCredits}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground">Monthly</div>
                  </div>
                  <div className="rounded-lg border border-border p-2.5 text-center">
                    <div className="text-lg tabular-nums font-semibold">{balance.bonusCredits}</div>
                    <div className="text-[10px] text-muted-foreground">Bonus</div>
                  </div>
                </div>

                <Separator />

                {/* Quick actions */}
                <div className="space-y-2">
                  <label className="text-xs font-medium">Gift Bonus Credits</label>
                  <Input
                    placeholder="Reason (required)"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="text-sm h-8"
                    disabled={adjusting}
                  />
                  <div className="flex items-center gap-1.5">
                    {[10, 25, 50, 100].map((amt) => (
                      <Button
                        key={amt}
                        variant="outline"
                        size="sm"
                        disabled={adjusting || !reason.trim()}
                        onClick={() => handleAdjust(amt)}
                        className="flex-1"
                      >
                        +{amt}
                      </Button>
                    ))}
                  </div>
                </div>

                <Separator />

                {/* Manual override (collapsed) */}
                <div>
                  <button
                    onClick={() => setShowOverride(!showOverride)}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showOverride ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                    Manual Override
                  </button>

                  {showOverride && (
                    <div className="mt-3 space-y-3 rounded-lg border border-border p-3">
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-muted-foreground text-[10px]">Monthly Used</label>
                          <Input
                            type="number"
                            min={0}
                            max={1000}
                            value={editMonthlyUsed}
                            onChange={(e) =>
                              setEditMonthlyUsed(
                                Math.max(0, Math.min(1000, parseInt(e.target.value) || 0))
                              )
                            }
                            className="h-7 tabular-nums text-sm"
                            disabled={adjusting}
                          />
                        </div>
                        <div>
                          <label className="text-muted-foreground text-[10px]">Allocation</label>
                          <Input
                            type="number"
                            min={0}
                            max={1000}
                            value={editMonthlyCredits}
                            onChange={(e) =>
                              setEditMonthlyCredits(
                                Math.max(0, Math.min(1000, parseInt(e.target.value) || 0))
                              )
                            }
                            className="h-7 tabular-nums text-sm"
                            disabled={adjusting}
                          />
                        </div>
                        <div>
                          <label className="text-muted-foreground text-[10px]">Bonus</label>
                          <Input
                            type="number"
                            min={0}
                            max={5000}
                            value={editBonusCredits}
                            onChange={(e) =>
                              setEditBonusCredits(
                                Math.max(0, Math.min(5000, parseInt(e.target.value) || 0))
                              )
                            }
                            className="h-7 tabular-nums text-sm"
                            disabled={adjusting}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          disabled={adjusting || !creditsDirty || !reason.trim()}
                          onClick={handleSetCredits}
                          className="text-xs"
                        >
                          Save Changes
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={adjusting || !reason.trim()}
                          onClick={() => {
                            setEditMonthlyUsed(editMonthlyCredits);
                            setEditBonusCredits(0);
                            handleSetCredits();
                          }}
                          className="text-xs text-destructive hover:text-destructive"
                        >
                          Zero Out
                        </Button>
                        {!reason.trim() && (
                          <span className="text-[10px] text-muted-foreground">Enter a reason above</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No credit balance</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Subscription */}
      {subscription && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Subscription</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-muted-foreground">Status</div>
                <Badge
                  variant="outline"
                  className={STATUS_COLORS[subscription.status] || ""}
                >
                  {subscription.status}
                </Badge>
              </div>
              <div>
                <div className="text-muted-foreground">Plan</div>
                <div className="capitalize">{subscription.plan}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Interval</div>
                <div className="capitalize">{subscription.billingInterval}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Period</div>
                <div className="text-xs">
                  {subscription.currentPeriodStart
                    ? new Date(subscription.currentPeriodStart).toLocaleDateString()
                    : "—"}{" "}
                  →{" "}
                  {subscription.currentPeriodEnd
                    ? new Date(subscription.currentPeriodEnd).toLocaleDateString()
                    : "—"}
                </div>
              </div>
            </div>
            {subscription.stripeSubscriptionId && (
              <div className="mt-3 text-xs text-muted-foreground font-mono">
                Stripe: {subscription.stripeSubscriptionId}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Recent generations with previews */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Recent Generations</CardTitle>
          <CardDescription className="text-xs">Last 20 — click to expand</CardDescription>
        </CardHeader>
        <CardContent>
          {recentGenerations.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              No generations
            </p>
          ) : (
            <div className="space-y-1">
              {recentGenerations.map((gen) => {
                const isExpanded = expandedGen === gen.id;
                return (
                  <div key={gen.id} className="rounded-lg border border-border overflow-hidden">
                    <button
                      onClick={() => setExpandedGen(isExpanded ? null : gen.id)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-accent/50 transition-colors"
                    >
                      {/* Thumbnail */}
                      {gen.images.length > 0 ? (
                        <img
                          src={gen.images[0]}
                          alt=""
                          className="h-8 w-8 rounded object-cover shrink-0 checkerboard"
                        />
                      ) : (
                        <div className="h-8 w-8 rounded bg-muted shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-muted-foreground truncate">
                          {gen.prompt || "No prompt"}
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[10px] shrink-0 capitalize">
                        {gen.mode}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[10px] shrink-0 ${STATUS_COLORS[gen.status] || ""}`}
                      >
                        {gen.status}
                      </Badge>
                      <span className="text-xs tabular-nums text-muted-foreground shrink-0 w-14 text-right">
                        {gen.creditsCost} cr
                      </span>
                      <span className="text-[10px] text-muted-foreground shrink-0 w-20 text-right">
                        {new Date(gen.createdAt).toLocaleDateString()}
                      </span>
                      {isExpanded ? (
                        <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
                      ) : (
                        <ChevronRight className="h-3 w-3 text-muted-foreground shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="border-t border-border px-3 py-3 space-y-2 bg-accent/30">
                        {gen.prompt && (
                          <p className="text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">Prompt:</span> {gen.prompt}
                          </p>
                        )}
                        {gen.images.length > 0 ? (
                          <div className="flex gap-2 flex-wrap">
                            {gen.images.map((url, i) => (
                              <a
                                key={i}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <img
                                  src={url}
                                  alt={`Result ${i + 1}`}
                                  className="h-24 w-24 rounded-lg object-cover checkerboard border border-border hover:ring-2 hover:ring-primary/50 transition-shadow"
                                />
                              </a>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">No images</p>
                        )}
                        <p className="text-[10px] font-mono text-muted-foreground">
                          ID: {gen.id}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent transactions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Recent Transactions</CardTitle>
          <CardDescription className="text-xs">Last 30</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Description</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentTransactions.map((tx) => (
                <TableRow key={tx.id}>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(tx.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px]">
                      {tx.type}
                    </Badge>
                  </TableCell>
                  <TableCell
                    className={`tabular-nums ${tx.amount > 0 ? "text-green-500" : "text-red-500"}`}
                  >
                    {tx.amount > 0 ? "+" : ""}
                    {tx.amount}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">
                    {tx.description || "—"}
                  </TableCell>
                </TableRow>
              ))}
              {recentTransactions.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="text-center text-muted-foreground py-4"
                  >
                    No transactions
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
