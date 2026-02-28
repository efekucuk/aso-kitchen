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
import { ArrowLeft } from "lucide-react";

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
  const [adjustment, setAdjustment] = useState("");
  const [reason, setReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const [editMonthlyUsed, setEditMonthlyUsed] = useState(0);
  const [editMonthlyCredits, setEditMonthlyCredits] = useState(0);
  const [editBonusCredits, setEditBonusCredits] = useState(0);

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
        // Refresh data
        const refreshed = await fetch(`/api/admin/users/${id}`).then((r) =>
          r.json()
        );
        setData(refreshed);
        setAdjustment("");
        setReason("");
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
        const refreshed = await fetch(`/api/admin/users/${id}`).then((r) =>
          r.json()
        );
        setData(refreshed);
        setReason("");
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

  const computedRemaining = editMonthlyCredits - editMonthlyUsed + editBonusCredits;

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
          </CardHeader>
          <CardContent>
            {balance ? (
              <>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm mb-3">
                  <div>
                    <label className="text-muted-foreground text-xs">Monthly Used</label>
                    <div className="flex items-center gap-1.5 mt-0.5">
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
                        className="h-8 w-20 tabular-nums"
                        disabled={adjusting}
                      />
                      <span className="text-muted-foreground">/ {editMonthlyCredits}</span>
                    </div>
                  </div>
                  <div>
                    <label className="text-muted-foreground text-xs">Monthly Allocation</label>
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
                      className="h-8 w-20 tabular-nums mt-0.5"
                      disabled={adjusting}
                    />
                  </div>
                  <div>
                    <label className="text-muted-foreground text-xs">Bonus Credits</label>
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
                      className="h-8 w-20 tabular-nums mt-0.5"
                      disabled={adjusting}
                    />
                  </div>
                  <div>
                    <label className="text-muted-foreground text-xs">Remaining</label>
                    <div className="tabular-nums font-medium mt-0.5 h-8 flex items-center">
                      {computedRemaining}
                    </div>
                  </div>
                  <div className="col-span-2 flex justify-between">
                    <span className="text-muted-foreground text-xs">Resets</span>
                    <span className="text-xs">
                      {new Date(balance.cycleResetAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <Separator className="my-3" />

                <div className="space-y-2">
                  <Input
                    placeholder="Reason (required)"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="text-sm h-8"
                    disabled={adjusting}
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      size="sm"
                      disabled={adjusting || !creditsDirty || !reason.trim()}
                      onClick={handleSetCredits}
                    >
                      Save Changes
                    </Button>
                    <div className="flex items-center gap-1">
                      {[-10, 10, 25].map((amt) => (
                        <Button
                          key={amt}
                          variant="outline"
                          size="sm"
                          disabled={adjusting || !reason.trim()}
                          onClick={() => handleAdjust(amt)}
                        >
                          {amt > 0 ? `+${amt}` : amt}
                        </Button>
                      ))}
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={adjusting || !reason.trim()}
                        onClick={() => {
                          setEditMonthlyUsed(editMonthlyCredits);
                          setEditBonusCredits(0);
                        }}
                      >
                        Zero Out
                      </Button>
                    </div>
                  </div>
                </div>
              </>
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

      {/* Recent generations */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Recent Generations</CardTitle>
          <CardDescription className="text-xs">Last 20</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Credits</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentGenerations.map((gen) => (
                <TableRow key={gen.id}>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(gen.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="capitalize text-sm">{gen.mode}</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={`text-[10px] ${STATUS_COLORS[gen.status] || ""}`}
                    >
                      {gen.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-sm">
                    {gen.creditsCost}
                  </TableCell>
                </TableRow>
              ))}
              {recentGenerations.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="text-center text-muted-foreground py-4"
                  >
                    No generations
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
