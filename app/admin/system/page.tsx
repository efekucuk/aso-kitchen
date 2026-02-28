"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AlertTriangle, Zap } from "lucide-react";

interface CircuitBreakerStatus {
  consecutiveFailures: number;
  isTripped: boolean;
  tripMetadata: {
    trippedAt: string;
    consecutiveFailures: number;
    cooldownSeconds: number;
  } | null;
  threshold: number;
  cooldownSeconds: number;
}

interface KillSwitchItem {
  key: string;
  enabled: boolean;
  label: string;
  description: string;
}

interface AuditEntry {
  id: string;
  adminEmail: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export default function AdminSystemPage() {
  const [switches, setSwitches] = useState<KillSwitchItem[]>([]);
  const [switchesLoading, setSwitchesLoading] = useState(true);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [cbStatus, setCbStatus] = useState<CircuitBreakerStatus | null>(null);

  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditOffset, setAuditOffset] = useState(0);
  const [auditLoading, setAuditLoading] = useState(true);

  // Fetch kill switches + circuit breaker status
  const fetchSwitches = useCallback(async () => {
    setSwitchesLoading(true);
    try {
      const res = await fetch("/api/admin/killswitch");
      const data = await res.json();
      setSwitches(data.switches || []);
      if (data.circuitBreaker) setCbStatus(data.circuitBreaker);
    } catch (err) {
      console.error(err);
    } finally {
      setSwitchesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSwitches();
  }, [fetchSwitches]);

  // Fetch audit logs
  const fetchAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await fetch(
        `/api/admin/audit?limit=50&offset=${auditOffset}`
      );
      const data = await res.json();
      if (auditOffset === 0) {
        setAuditLogs(data.logs || []);
      } else {
        setAuditLogs((prev) => [...prev, ...(data.logs || [])]);
      }
      setAuditTotal(data.total || 0);
    } catch (error) {
      console.error("Failed to fetch audit logs:", error);
    } finally {
      setAuditLoading(false);
    }
  }, [auditOffset]);

  useEffect(() => {
    fetchAuditLogs();
  }, [fetchAuditLogs]);

  const handleToggle = async (key: string, newEnabled: boolean) => {
    if (newEnabled) {
      const confirmed = confirm(
        `Are you sure you want to enable "${switches.find((s) => s.key === key)?.label}"?\n\nThis will affect production users immediately.`
      );
      if (!confirmed) return;
    }

    setTogglingKey(key);
    try {
      const res = await fetch("/api/admin/killswitch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, enabled: newEnabled }),
      });

      if (res.ok) {
        setSwitches((prev) =>
          prev.map((s) =>
            s.key === key ? { ...s, enabled: newEnabled } : s
          )
        );
        // Refresh audit log + circuit breaker status
        setAuditOffset(0);
        fetchSwitches();
      }
    } catch {
      alert("Failed to toggle kill switch");
    } finally {
      setTogglingKey(null);
    }
  };

  const activeWarnings = switches.filter((s) => s.enabled);

  return (
    <div className="space-y-8">
      <h1 className="text-xl font-semibold">System</h1>

      {/* Active warnings */}
      {activeWarnings.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Active Kill Switches</AlertTitle>
          <AlertDescription>
            {activeWarnings.map((s) => s.label).join(", ")}{" "}
            {activeWarnings.length === 1 ? "is" : "are"} currently enabled.
          </AlertDescription>
        </Alert>
      )}

      {/* Circuit breaker status */}
      {cbStatus && (cbStatus.isTripped || cbStatus.consecutiveFailures > 0) && (
        <Card className={cbStatus.isTripped ? "border-amber-500/50 bg-amber-500/5" : ""}>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-500" />
              <CardTitle className="text-sm">Circuit Breaker</CardTitle>
              {cbStatus.isTripped ? (
                <Badge className="bg-amber-500/20 text-amber-500 border-amber-500/30 text-[10px]">
                  AUTO-TRIPPED
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px]">
                  MONITORING
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-1">
            {cbStatus.isTripped && cbStatus.tripMetadata ? (
              <>
                <p className="text-xs text-muted-foreground">
                  Tripped at {new Date(cbStatus.tripMetadata.trippedAt).toLocaleString()} after{" "}
                  {cbStatus.tripMetadata.consecutiveFailures} consecutive all-fail generations.
                </p>
                <p className="text-xs text-amber-500">
                  Auto-recovers in ~{Math.ceil(cbStatus.cooldownSeconds / 60)} min (TTL-based)
                </p>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                {cbStatus.consecutiveFailures}/{cbStatus.threshold} consecutive failures
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Kill switches */}
      <div>
        <h2 className="text-sm font-semibold mb-4">Kill Switches</h2>
        {switchesLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {switches.map((sw) => (
              <Card
                key={sw.key}
                className={
                  sw.enabled ? "border-destructive/50 bg-destructive/5" : ""
                }
              >
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm">{sw.label}</CardTitle>
                    <Switch
                      checked={sw.enabled}
                      disabled={togglingKey === sw.key}
                      onCheckedChange={(checked) =>
                        handleToggle(sw.key, checked)
                      }
                    />
                  </div>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-xs">
                    {sw.description}
                  </CardDescription>
                  {sw.enabled && (
                    <div className="flex items-center gap-2 mt-2">
                      <Badge variant="destructive" className="text-[10px]">
                        ACTIVE
                      </Badge>
                      {sw.key === "global_generation_disabled" && cbStatus?.isTripped && (
                        <Badge className="bg-amber-500/20 text-amber-500 border-amber-500/30 text-[10px]">
                          AUTO-TRIPPED
                        </Badge>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Audit Log */}
      <div>
        <h2 className="text-sm font-semibold mb-4">Audit Log</h2>
        <Card>
          <CardContent className="pt-4">
            {auditLoading && auditLogs.length === 0 ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Admin</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Target</TableHead>
                      <TableHead>Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-sm">
                          {log.adminEmail}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {log.action}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {log.targetType && (
                            <span>
                              {log.targetType}
                              {log.targetId && (
                                <span className="font-mono text-xs ml-1">
                                  {log.targetId.slice(0, 8)}...
                                </span>
                              )}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                          {log.details
                            ? JSON.stringify(log.details)
                            : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                    {auditLogs.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="text-center text-muted-foreground py-8"
                        >
                          No audit entries yet
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>

                {auditLogs.length < auditTotal && (
                  <div className="flex justify-center mt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={auditLoading}
                      onClick={() => setAuditOffset(auditLogs.length)}
                    >
                      {auditLoading ? "Loading..." : "Load More"}
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
