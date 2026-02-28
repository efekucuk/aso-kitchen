"use client";

import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface Stats {
  users: {
    total: number;
    byPlan: Record<string, number>;
    newToday: number;
    newWeek: number;
    newMonth: number;
    active7d: number;
    paid: number;
    conversionRate: number;
  };
  revenue: {
    mrr: number;
    activeSubscriptions: { plan: string; interval: string; count: number }[];
  };
  generations: {
    today: number;
    week: number;
    month: number;
    byMode: Record<string, number>;
    byStatus: Record<string, number>;
    successRate: number;
  };
  cost: {
    estimated30d: number;
    byResolution: Record<string, number>;
    margin: number;
  };
  credits: {
    totalIssued: number;
    totalConsumed: number;
    totalRefunded: number;
    utilizationRate: number;
  };
  topUsers: {
    userId: string;
    email: string;
    name: string | null;
    genCount: number;
  }[];
}

function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription className="text-xs">{label}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold tabular-nums">{value}</div>
        {sub && (
          <p className="text-xs text-muted-foreground mt-1">{sub}</p>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/stats")
      .then((r) => r.json())
      .then(setStats)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i}>
              <CardHeader className="pb-2">
                <Skeleton className="h-3 w-20" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-7 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        Failed to load stats.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <h1 className="text-xl font-semibold">Dashboard</h1>

      {/* Row 1: Key metrics */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard
          label="Total Users"
          value={stats.users.total.toLocaleString()}
          sub={`+${stats.users.newToday} today`}
        />
        <StatCard
          label="Paid Users"
          value={stats.users.paid}
          sub={`${stats.users.conversionRate}% conversion`}
        />
        <StatCard
          label="Active (7d)"
          value={stats.users.active7d}
        />
        <StatCard
          label="MRR"
          value={`$${stats.revenue.mrr.toFixed(2)}`}
        />
        <StatCard
          label="Conversion Rate"
          value={`${stats.users.conversionRate}%`}
        />
      </div>

      {/* Row 2: Generation stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Generations (30d)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Today</span>
                <span className="font-medium tabular-nums">{stats.generations.today}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">This Week</span>
                <span className="font-medium tabular-nums">{stats.generations.week}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">This Month</span>
                <span className="font-medium tabular-nums">{stats.generations.month}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Success Rate</span>
                <span className="font-medium tabular-nums">{stats.generations.successRate}%</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">By Mode</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(stats.generations.byMode).map(([mode, count]) => (
                <div key={mode} className="flex justify-between text-sm">
                  <span className="text-muted-foreground capitalize">{mode}</span>
                  <span className="font-medium tabular-nums">{count}</span>
                </div>
              ))}
              {Object.keys(stats.generations.byMode).length === 0 && (
                <p className="text-sm text-muted-foreground">No data</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">By Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(stats.generations.byStatus).map(([status, count]) => (
                <div key={status} className="flex justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={status === "succeeded" ? "default" : status === "failed" ? "destructive" : "secondary"}
                      className="text-[10px] px-1.5"
                    >
                      {status}
                    </Badge>
                  </div>
                  <span className="font-medium tabular-nums">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Cost & Revenue */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Cost (30d)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              ${stats.cost.estimated30d.toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Estimated Replicate cost
            </p>
            <div className="mt-4 space-y-2">
              {Object.entries(stats.cost.byResolution).map(([res, count]) => (
                <div key={res} className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{res}</span>
                  <span className="tabular-nums">{count} images</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Margin</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {stats.cost.margin}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              MRR ${stats.revenue.mrr.toFixed(2)} - Cost ${stats.cost.estimated30d.toFixed(2)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Subscriptions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats.revenue.activeSubscriptions.map((sub) => (
                <div key={`${sub.plan}-${sub.interval}`} className="flex justify-between text-sm">
                  <span className="text-muted-foreground capitalize">
                    {sub.plan} ({sub.interval})
                  </span>
                  <span className="font-medium tabular-nums">{sub.count}</span>
                </div>
              ))}
              {stats.revenue.activeSubscriptions.length === 0 && (
                <p className="text-sm text-muted-foreground">No active subscriptions</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 4: Top users */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Top Users by Generations (30d)</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead className="text-right">Generations</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stats.topUsers.map((user) => (
                <TableRow key={user.userId}>
                  <TableCell>
                    <div>
                      <div className="text-sm font-medium">{user.name || "—"}</div>
                      <div className="text-xs text-muted-foreground">{user.email}</div>
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {user.genCount}
                  </TableCell>
                </TableRow>
              ))}
              {stats.topUsers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={2} className="text-center text-muted-foreground">
                    No data
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Row 5: Credit economy */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Credits Issued (30d)" value={stats.credits.totalIssued} />
        <StatCard label="Credits Consumed" value={stats.credits.totalConsumed} />
        <StatCard label="Credits Refunded" value={stats.credits.totalRefunded} />
        <StatCard
          label="Utilization Rate"
          value={`${stats.credits.utilizationRate}%`}
        />
      </div>
    </div>
  );
}
