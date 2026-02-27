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
import { Eye, EyeOff, ExternalLink, Plus, Trash2, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";

const BATCH_OPTIONS = [1, 2, 3] as const;

const STYLE_PRESETS = [
  { id: "flat", label: "Flat", description: "Clean & modern" },
  { id: "3d", label: "3D", description: "Rich & dimensional" },
  { id: "glassmorphism", label: "Glass", description: "Frosted & translucent" },
  { id: "pixel-art", label: "Pixel", description: "Retro & nostalgic" },
];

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
  const [defaultBatch, setDefaultBatch] = useState<1 | 2 | 3>(2);
  const [defaultStyle, setDefaultStyle] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [showToken, setShowToken] = useState(false);

  // API Keys state (Studio only)
  const [apiKeys, setApiKeys] = useState<ApiKeyInfo[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [creatingKey, setCreatingKey] = useState(false);
  const [newKeyValue, setNewKeyValue] = useState<string | null>(null);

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
      toast.error("Failed to create API key");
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
      toast.error("Failed to revoke key");
    }
  };

  const handleCopyKey = (value: string) => {
    navigator.clipboard.writeText(value);
    toast.success("Copied to clipboard");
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
            <TabsTrigger value="api" className="flex-1">
              API
            </TabsTrigger>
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
                    onClick={() => setDefaultBatch(size)}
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
                    onClick={() =>
                      setDefaultStyle(
                        defaultStyle === preset.id ? "" : preset.id
                      )
                    }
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
                    Key created! Copy it now — it won&apos;t be shown again.
                  </p>
                  <div className="flex gap-2">
                    <code className="flex-1 rounded bg-background px-2 py-1.5 text-xs font-mono text-foreground break-all">
                      {newKeyValue}
                    </code>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        handleCopyKey(newKeyValue);
                        setNewKeyValue(null);
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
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
                          onClick={() => handleRevokeKey(key.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          )}

          <TabsContent value="api" className="mt-4 space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Replicate API Token
              </label>
              <p className="text-xs text-muted-foreground">
                Provide your own token for unlimited generations. Get one
                at replicate.com.
              </p>
              <div className="relative">
                <Input
                  type={showToken ? "text" : "password"}
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder="r8_..."
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowToken(!showToken)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showToken ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <Button variant="outline" size="sm" disabled className="w-full mt-2">
                Save Token
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="about" className="mt-4 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Version</span>
                <span className="text-sm font-medium">0.1.0</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Model</span>
                <span className="text-sm font-medium">Nano Banana 2</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Framework</span>
                <span className="text-sm font-medium">Next.js 16</span>
              </div>
            </div>

            <div className="pt-2 border-t border-border space-y-2">
              <a
                href="https://replicate.com"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
              >
                Replicate
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href="https://github.com"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
              >
                GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
