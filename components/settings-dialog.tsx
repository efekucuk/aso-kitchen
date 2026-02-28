"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, Plus, Trash2, Copy, Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { signOut } from "next-auth/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useWorkspace } from "@/lib/workspace-context";
import type { BatchSize } from "@/lib/types";

const SETTINGS_KEY = "asokitchen:settings";

const BATCH_OPTIONS = [1, 2, 3] as const;

const STYLE_PRESETS = [
  { id: "flat", label: "Flat", description: "Clean & modern" },
  { id: "3d", label: "3D", description: "Rich & dimensional" },
  { id: "glassmorphism", label: "Glass", description: "Frosted & translucent" },
  { id: "pixel-art", label: "Pixel", description: "Retro & nostalgic" },
];

/** Read saved settings from localStorage (safe for SSR). */
export function loadSavedSettings(): {
  defaultBatch: BatchSize;
  defaultStyle: string;
} {
  if (typeof window === "undefined")
    return { defaultBatch: 2, defaultStyle: "" };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { defaultBatch: 2, defaultStyle: "" };
    const parsed = JSON.parse(raw);
    const batch = [1, 2, 3].includes(parsed.defaultBatch)
      ? (parsed.defaultBatch as BatchSize)
      : 2;
    const style = typeof parsed.defaultStyle === "string" ? parsed.defaultStyle : "";
    return { defaultBatch: batch, defaultStyle: style };
  } catch {
    return { defaultBatch: 2, defaultStyle: "" };
  }
}

interface ApiKeyInfo {
  id: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  createdAt: string;
}

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const { data: session } = useSession();
  const [, dispatch] = useWorkspace();

  // Initialize from localStorage
  const [defaultBatch, setDefaultBatch] = useState<BatchSize>(() => {
    return loadSavedSettings().defaultBatch;
  });
  const [defaultStyle, setDefaultStyle] = useState(() => {
    return loadSavedSettings().defaultStyle;
  });

  // Persist to localStorage whenever either value changes
  useEffect(() => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ defaultBatch, defaultStyle })
    );
  }, [defaultBatch, defaultStyle]);

  // API Keys state (Studio only)
  const [apiKeys, setApiKeys] = useState<ApiKeyInfo[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [creatingKey, setCreatingKey] = useState(false);
  const [newKeyValue, setNewKeyValue] = useState<string | null>(null);
  const [keyToRevoke, setKeyToRevoke] = useState<string | null>(null);

  // Account deletion state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const isStudio = (session?.user as Record<string, unknown>)?.plan === "studio";

  // Load API keys when dialog opens (Studio only)
  useEffect(() => {
    if (!open || !isStudio) return;
    setKeysLoading(true);
    fetch("/api/keys")
      .then((r) => r.json())
      .then((data) => setApiKeys(data.keys || []))
      .catch(() => {})
      .finally(() => setKeysLoading(false));
  }, [open, isStudio]);

  const handleCreateKey = async () => {
    if (!newKeyName.trim()) return;
    setCreatingKey(true);
    try {
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newKeyName.trim() }),
      });
      const data = await res.json();
      if (data.rawKey) {
        setNewKeyValue(data.rawKey);
        setApiKeys((prev) => [
          ...prev,
          {
            id: data.id,
            name: newKeyName.trim(),
            prefix: data.prefix,
            lastUsedAt: null,
            createdAt: new Date().toISOString(),
          },
        ]);
        setNewKeyName("");
      }
    } catch {
      toast.error("Couldn't create API key");
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    try {
      const res = await fetch(`/api/keys?id=${keyId}`, { method: "DELETE" });
      if (res.ok) {
        setApiKeys((prev) => prev.filter((k) => k.id !== keyId));
        toast.success("API key revoked");
      }
    } catch {
      toast.error("Couldn't revoke that key");
    }
  };

  const handleCopyKey = (value: string) => {
    navigator.clipboard.writeText(value);
    toast.success("Copied to clipboard");
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Deletion failed");
      }
      toast.success("Account deleted.");
      setDeleteDialogOpen(false);
      onOpenChange(false);
      await signOut({ callbackUrl: "/" });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Couldn't delete account. Please try again."
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Configure defaults and manage your account.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="general" className="w-full">
          <TabsList className="w-full">
            <TabsTrigger value="general" className="flex-1">
              General
            </TabsTrigger>
            {isStudio && (
              <TabsTrigger value="api-keys" className="flex-1">
                API Keys
              </TabsTrigger>
            )}
            <TabsTrigger value="about" className="flex-1">
              About
            </TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="mt-4 space-y-5">
            {/* Default Batch Size */}
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Default Batch Size
              </label>
              <p className="text-xs text-muted-foreground">
                Number of variations generated per request.
              </p>
              <div className="flex gap-1.5">
                {BATCH_OPTIONS.map((size) => (
                  <button
                    key={size}
                    onClick={() => {
                      setDefaultBatch(size);
                      dispatch({ type: "SET_BATCH_SIZE", payload: size });
                    }}
                    className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                      defaultBatch === size
                        ? "border-foreground/30 bg-accent text-foreground"
                        : "border-border bg-background text-muted-foreground hover:bg-accent/50"
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            {/* Default Style */}
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Default Style
              </label>
              <p className="text-xs text-muted-foreground">
                Applied automatically to new generations. Override per-session in the composer.
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => {
                      const newStyle =
                        defaultStyle === preset.id ? "" : preset.id;
                      setDefaultStyle(newStyle);
                      dispatch({
                        type: "SET_STYLE_PRESET",
                        payload: newStyle,
                      });
                    }}
                    className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      defaultStyle === preset.id
                        ? "border-foreground/30 bg-accent"
                        : "border-border bg-background hover:bg-accent/50"
                    }`}
                  >
                    <p
                      className={`text-xs font-medium ${
                        defaultStyle === preset.id
                          ? "text-foreground"
                          : "text-muted-foreground"
                      }`}
                    >
                      {preset.label}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {preset.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Danger Zone */}
            <div className="space-y-2 rounded-lg border border-destructive/30 p-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
                <label className="text-sm font-medium text-destructive">
                  Danger Zone
                </label>
              </div>
              <p className="text-xs text-muted-foreground">
                Permanently delete your account and all associated data.
              </p>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  setDeleteConfirmText("");
                  setDeleteDialogOpen(true);
                }}
              >
                Delete Account
              </Button>
            </div>

            {/* Delete account confirmation */}
            <AlertDialog
              open={deleteDialogOpen}
              onOpenChange={(open) => {
                if (!open) {
                  setDeleteDialogOpen(false);
                  setDeleteConfirmText("");
                }
              }}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete your account, all generations,
                    and cancel any active subscription. This action cannot be
                    undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="space-y-2 py-2">
                  <p className="text-sm text-muted-foreground">
                    Type <span className="font-mono font-semibold text-foreground">DELETE</span> to confirm.
                  </p>
                  <Input
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Type DELETE"
                    className="font-mono"
                    autoComplete="off"
                  />
                </div>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={deleting}>
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    disabled={deleteConfirmText !== "DELETE" || deleting}
                    onClick={(e) => {
                      e.preventDefault();
                      handleDeleteAccount();
                    }}
                  >
                    {deleting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                        Deleting...
                      </>
                    ) : (
                      "Delete Account"
                    )}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </TabsContent>

          {isStudio && (
            <TabsContent value="api-keys" className="mt-4 space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">API Keys</label>
                <p className="text-xs text-muted-foreground">
                  Create API keys to use ASO Kitchen programmatically (60 req/min).
                </p>
              </div>

              {/* New key just created */}
              {newKeyValue && (
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
                  <p className="text-xs font-medium text-primary">
                    Key created! Copy it now. It won&apos;t be shown again.
                  </p>
                  <div className="flex gap-2">
                    <code className="flex-1 rounded bg-background px-2 py-1.5 text-xs font-mono text-foreground break-all">
                      {newKeyValue}
                    </code>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyKey(newKeyValue)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setNewKeyValue(null)}
                    >
                      Got it
                    </Button>
                  </div>
                </div>
              )}

              {/* Create key form */}
              <div className="flex gap-2">
                <Input
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Key name (e.g., CI/CD)"
                  className="flex-1 text-sm"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreateKey();
                  }}
                />
                <Button
                  onClick={handleCreateKey}
                  disabled={creatingKey || !newKeyName.trim()}
                  size="sm"
                >
                  {creatingKey ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>

              {/* Key list */}
              {keysLoading ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : apiKeys.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  No API keys yet.
                </p>
              ) : (
                <div className="rounded-lg border border-border divide-y divide-border">
                  {apiKeys.map((key) => (
                    <div
                      key={key.id}
                      className="flex items-center justify-between px-3 py-2.5"
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="text-xs font-medium truncate">
                          {key.name}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-mono">
                          {key.prefix}...
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {key.lastUsedAt && (
                          <Badge variant="outline" className="text-[10px]">
                            Used{" "}
                            {new Date(key.lastUsedAt).toLocaleDateString()}
                          </Badge>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                          onClick={() => setKeyToRevoke(key.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Revoke confirmation dialog */}
              <AlertDialog
                open={keyToRevoke !== null}
                onOpenChange={(open) => {
                  if (!open) setKeyToRevoke(null);
                }}
              >
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Revoke API key?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This key will immediately stop working. Any integrations
                      using it will break.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() => {
                        if (keyToRevoke) {
                          handleRevokeKey(keyToRevoke);
                          setKeyToRevoke(null);
                        }
                      }}
                    >
                      Revoke
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </TabsContent>
          )}

          <TabsContent value="about" className="mt-4 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Version</span>
                <span className="text-sm font-medium">0.1.0</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Generation</span>
                <span className="text-sm font-medium">Multi-model</span>
              </div>
            </div>

            <div className="pt-2 border-t border-border space-y-2">
              <a
                href="https://aso.kitchen"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
              >
                Website
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href="https://aso.kitchen/contact"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
              >
                Contact Us
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href="https://aso.kitchen/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
              >
                Privacy Policy
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href="https://aso.kitchen/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
              >
                Terms of Service
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
