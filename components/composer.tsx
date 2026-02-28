"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SettingsPopover } from "@/components/settings-popover";
import {
  Plus,
  Upload,
  Link,
  ArrowUp,
  Square,
  X,
  Loader2,
  Snowflake,
  Ghost,
  Heart,
  Sun,
  PartyPopper,
  Clock,
  Clover,
  Egg,
  GraduationCap,
  Leaf,
  Trophy,
  Sparkles,
  Zap,
  Crown,
  SlidersHorizontal,
  Palette,
} from "lucide-react";
import { toast } from "sonner";
import { useSession } from "next-auth/react";
import { useWorkspace } from "@/lib/workspace-context";
import { useUsage } from "@/lib/use-usage";
import { addToRefCache, loadRefCache } from "@/lib/ref-image-cache";
import { useMemo } from "react";
import type { Theme, AppData, BatchSize } from "@/lib/types";

const SEASONS: { value: Theme; label: string; icon: React.ReactNode }[] = [
  { value: "halloween", label: "Halloween", icon: <Ghost className="h-3.5 w-3.5" /> },
  { value: "holiday", label: "Christmas", icon: <Snowflake className="h-3.5 w-3.5" /> },
  { value: "newyear", label: "New Year", icon: <PartyPopper className="h-3.5 w-3.5" /> },
  { value: "valentines", label: "Valentine's", icon: <Heart className="h-3.5 w-3.5" /> },
  { value: "stpatricks", label: "St. Patrick's", icon: <Clover className="h-3.5 w-3.5" /> },
  { value: "easter", label: "Easter", icon: <Egg className="h-3.5 w-3.5" /> },
  { value: "summer", label: "Summer", icon: <Sun className="h-3.5 w-3.5" /> },
  { value: "backtoschool", label: "Back to School", icon: <GraduationCap className="h-3.5 w-3.5" /> },
  { value: "thanksgiving", label: "Thanksgiving", icon: <Leaf className="h-3.5 w-3.5" /> },
  { value: "worldcup", label: "World Cup", icon: <Trophy className="h-3.5 w-3.5" /> },
  { value: "lunar", label: "Lunar New Year", icon: <Sparkles className="h-3.5 w-3.5" /> },
  { value: "blackfriday", label: "Black Friday", icon: <Zap className="h-3.5 w-3.5" /> },
  { value: "anniversary", label: "Anniversary", icon: <Crown className="h-3.5 w-3.5" /> },
];

const BATCH_SIZES: BatchSize[] = [1, 2, 3];

interface ComposerProps {
  onSend: () => void;
  onCancel?: () => void;
  hasResults: boolean;
}

export function Composer({ onSend, onCancel, hasResults }: ComposerProps) {
  const [state, dispatch] = useWorkspace();
  const { data: session } = useSession();
  const { usage } = useUsage();
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [showRecentImages, setShowRecentImages] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Listen for external triggers (from welcome screen quick actions)
  useEffect(() => {
    const fileHandler = () => fileRef.current?.click();
    const urlHandler = () => setShowUrlInput(true);
    window.addEventListener("aso-kitchen:open-file-picker", fileHandler);
    window.addEventListener("aso-kitchen:open-url-input", urlHandler);
    return () => {
      window.removeEventListener("aso-kitchen:open-file-picker", fileHandler);
      window.removeEventListener("aso-kitchen:open-url-input", urlHandler);
    };
  }, []);

  const canSend =
    !state.generating &&
    !cooldown &&
    (state.inputText.trim().length > 0 ||
      (state.attachedImage && state.seasonalTheme) ||
      state.pendingUpscale);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxHeight = 4 * 24; // ~4 lines
    el.style.height = Math.min(el.scrollHeight, maxHeight) + "px";
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [state.inputText]);

  const handleSend = useCallback(() => {
    if (!canSend) return;
    onSend();
    setCooldown(true);
    setTimeout(() => setCooldown(false), 2000);
  }, [canSend, onSend]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        const url = e.target?.result as string;
        dispatch({
          type: "ATTACH_IMAGE",
          payload: { url, source: "upload" },
        });
        addToRefCache({ url, label: file.name }, session?.user?.id);
      };
      reader.readAsDataURL(file);
    },
    [dispatch, session?.user?.id]
  );

  const handleFetchUrl = async () => {
    if (!urlInput.trim()) return;
    setFetchingUrl(true);
    try {
      const res = await fetch(`/api/lookup?url=${encodeURIComponent(urlInput)}`);
      const data: AppData & { icon: string; error?: string } = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch");
      dispatch({
        type: "ATTACH_IMAGE",
        payload: { url: data.icon, source: "appstore" },
      });
      dispatch({ type: "SET_ATTACHED_APP_DATA", payload: data });
      addToRefCache({ url: data.icon, label: data.name }, session?.user?.id);
      setUrlInput("");
      setShowUrlInput(false);
    } catch (err) {
      toast.error("Couldn't find that app", {
        description: err instanceof Error ? err.message : "Check the URL and try again",
      });
    } finally {
      setFetchingUrl(false);
    }
  };

  // Drag-and-drop handlers
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  // Paste handler
  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) handleFile(file);
          return;
        }
      }
    },
    [handleFile]
  );

  const placeholder = state.pendingUpscale
    ? "Hit Send to upscale"
    : state.attachedImage && state.seasonalTheme
    ? "Hit Send to apply seasonal theme"
    : state.branchFrom && !state.seasonalTheme
    ? "Describe changes for this result..."
    : state.attachedImage
    ? "Describe the remix you want..."
    : hasResults
    ? "Refine these results..."
    : "What icon do you want to create?";

  const activeSeason = SEASONS.find((s) => s.value === state.seasonalTheme);

  // Compute implicit refinement source from the active tree node
  const implicitRefineThumb = useMemo(() => {
    if (state.branchFrom || state.attachedImage || state.pendingUpscale) return null;
    if (state.tree.length === 0 || !state.activeNodeId) return null;
    const activeNode = state.tree.find((n) => n.id === state.activeNodeId);
    const firstSucceeded = activeNode?.results.find(
      (r) => r.status === "succeeded" && r.imageUrl
    );
    return firstSucceeded?.imageUrl ?? null;
  }, [state.branchFrom, state.attachedImage, state.pendingUpscale, state.tree, state.activeNodeId]);

  // ─── Generating state: minimal bar ───
  if (state.generating) {
    return (
      <div className="bg-background px-4 py-3">
        <div className="rounded-xl border border-border bg-card/50 flex items-center gap-3 px-4 py-3">
          <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
          <span className="text-sm text-muted-foreground flex-1">Generating...</span>
          <button
            onClick={onCancel}
            className="shrink-0 flex h-7 w-7 items-center justify-center rounded-lg bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors"
            title="Stop generation"
          >
            <Square className="h-3 w-3 fill-current" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="bg-background px-4 py-3 space-y-2"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* URL input row */}
      {showUrlInput && (
        <div className="flex gap-2">
          <Input
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://apps.apple.com/app/..."
            className="flex-1 text-sm"
            onKeyDown={(e) => {
              if (e.key === "Enter") handleFetchUrl();
              if (e.key === "Escape") setShowUrlInput(false);
            }}
            autoFocus
          />
          <Button
            onClick={handleFetchUrl}
            disabled={fetchingUrl || !urlInput.trim()}
            size="sm"
            className="px-3 shrink-0"
          >
            {fetchingUrl ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Fetch"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowUrlInput(false)}
            className="px-2 shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {/* Recent images row */}
      {showRecentImages && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {loadRefCache(session?.user?.id).map((cached, i) => (
            <button
              key={`recent-${i}`}
              onClick={() => {
                dispatch({
                  type: "ATTACH_IMAGE",
                  payload: { url: cached.url, source: cached.url.startsWith("data:") ? "upload" : "appstore" },
                });
                setShowRecentImages(false);
              }}
              className="shrink-0 h-10 w-10 rounded-lg border border-border overflow-hidden hover:ring-2 hover:ring-ring transition-shadow"
              title={cached.label || "Recent image"}
            >
              <img src={cached.url} alt={cached.label || ""} className="h-full w-full object-cover" />
            </button>
          ))}
          <button
            onClick={() => setShowRecentImages(false)}
            className="shrink-0 flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Compact composer bar */}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = "";
        }}
      />

      <div
        className={`rounded-xl border transition-colors ${
          isDragging
            ? "border-primary bg-primary/5"
            : "border-border bg-card/50"
        }`}
        onPaste={handlePaste}
      >
        {/* Branching / upscale indicator */}
        {state.branchFrom && (
          <div className="flex items-center gap-2 px-3 pt-2.5 pb-1">
            <div className="flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/30 px-2.5 py-1">
              <img
                src={state.branchFrom.thumbUrl}
                alt="Branch source"
                className="h-5 w-5 rounded-[3px] object-cover"
              />
              <span className="text-[11px] font-medium text-primary">
                {state.pendingUpscale
                  ? `Upscaling to ${state.pendingUpscale}`
                  : "Branching from result"}
              </span>
              <button
                onClick={() => {
                  dispatch({ type: "SET_BRANCH_FROM", payload: null });
                  if (state.pendingUpscale) {
                    dispatch({ type: "SET_PENDING_UPSCALE", payload: null });
                    dispatch({ type: "SET_INPUT_TEXT", payload: "" });
                  }
                }}
                className="ml-0.5 text-primary/60 hover:text-primary transition-colors"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        {/* Implicit refinement indicator (auto-detected, no explicit branch click) */}
        {!state.branchFrom && implicitRefineThumb && (
          <div className="flex items-center gap-2 px-3 pt-2.5 pb-1">
            <div className="flex items-center gap-1.5 rounded-full bg-muted/50 border border-border px-2.5 py-1">
              <img
                src={implicitRefineThumb}
                alt="Refine source"
                className="h-5 w-5 rounded-[3px] object-cover"
              />
              <span className="text-[11px] font-medium text-muted-foreground">
                Refining from result
              </span>
              <button
                onClick={() => {
                  dispatch({ type: "SET_ACTIVE_NODE_ID", payload: null });
                }}
                className="ml-0.5 text-muted-foreground/60 hover:text-muted-foreground transition-colors"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        {/* Attached source image card (above input) */}
        {state.attachedImage && (
          <div className="flex items-center gap-2.5 px-3 pt-2.5 pb-1">
            <div className="relative shrink-0 group/thumb">
              <img
                src={state.attachedImage.thumbUrl || state.attachedImage.url}
                alt="Source"
                className="h-12 w-12 rounded-lg object-cover border border-border"
              />
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  dispatch({ type: "CLEAR_ATTACHMENT" });
                }}
                className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-background border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors opacity-0 group-hover/thumb:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
            <div className="flex flex-col min-w-0">
              {state.attachedAppData ? (
                <>
                  <span className="text-xs font-medium text-foreground truncate">
                    {state.attachedAppData.name}
                  </span>
                  <span className="text-[10px] text-muted-foreground truncate">
                    {state.attachedAppData.genres && state.attachedAppData.genres.length > 1
                      ? state.attachedAppData.genres.slice(0, 2).join(" / ")
                      : state.attachedAppData.genre}
                    {state.attachedAppData.developer && ` · ${state.attachedAppData.developer}`}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-xs font-medium text-foreground">Source image</span>
                  <span className="text-[10px] text-muted-foreground">Used as the base for remix</span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Active style references (inline preview) */}
        {state.referenceImages.length > 0 && (
          <div className="flex items-center gap-1.5 px-3 pt-1.5 pb-0.5">
            <span className="text-[10px] text-muted-foreground shrink-0">Style refs:</span>
            {state.referenceImages.map((ref, i) => (
              <div key={`ref-${i}`} className="relative group/ref shrink-0">
                <img
                  src={ref.url}
                  alt={ref.label || `Ref ${i + 1}`}
                  className="h-7 w-7 rounded-md object-cover border border-border"
                />
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    dispatch({
                      type: "SET_REFERENCE_IMAGES",
                      payload: state.referenceImages.filter((_, idx) => idx !== i),
                    });
                  }}
                  className="absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-background border border-border text-muted-foreground hover:text-foreground transition-colors opacity-0 group-hover/ref:opacity-100"
                >
                  <X className="h-2 w-2" />
                </button>
              </div>
            ))}
            <button
              onClick={() => setSettingsOpen(true)}
              className="flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground/50 transition-colors"
              title="Add style reference"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Input row */}
        <div className={`flex items-end gap-2 px-3 ${state.attachedImage || state.referenceImages.length > 0 ? "pt-1" : "pt-2.5"} pb-1`}>
          {/* Attach button */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                aria-label="Attach image or reference"
                className="shrink-0 mb-0.5 flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <Plus className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" sideOffset={8}>
              <DropdownMenuItem onClick={() => fileRef.current?.click()}>
                <Upload className="h-3.5 w-3.5 mr-2" />
                Upload source icon
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setShowUrlInput(true)}>
                <Link className="h-3.5 w-3.5 mr-2" />
                App Store URL
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
                <Palette className="h-3.5 w-3.5 mr-2" />
                Style references
              </DropdownMenuItem>
              {loadRefCache(session?.user?.id).length > 0 && (
                <DropdownMenuItem onClick={() => setShowRecentImages((v) => !v)}>
                  <Clock className="h-3.5 w-3.5 mr-2" />
                  Recent images
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Textarea */}
          <div className="flex-1 relative">
            <textarea
              ref={textareaRef}
              value={state.inputText}
              onChange={(e) => {
                if (!state.pendingUpscale) {
                  dispatch({ type: "SET_INPUT_TEXT", payload: e.target.value });
                }
              }}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              readOnly={!!state.pendingUpscale}
              rows={1}
              maxLength={2000}
              className={`w-full resize-none bg-transparent text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none min-h-[28px] py-1${state.pendingUpscale ? " opacity-50 cursor-default" : ""}`}
            />
            {state.inputText.length > 1500 && (
              <span className="absolute right-0 bottom-0 text-xs text-muted-foreground pointer-events-none">
                {state.inputText.length} / 2000
              </span>
            )}
          </div>
        </div>

        {/* Bottom: inline chips + send */}
        <div className="flex items-center gap-1.5 px-3 pb-2.5 pt-0.5">
          {/* Seasonal chip */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  state.seasonalTheme
                    ? "bg-primary/10 text-primary border border-primary/30"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                {activeSeason ? activeSeason.icon : <Snowflake className="h-3 w-3" />}
                <span>{activeSeason?.label || "Seasonal"}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" sideOffset={4}>
              {state.seasonalTheme && (
                <DropdownMenuItem
                  onClick={() =>
                    dispatch({ type: "SET_SEASONAL_THEME", payload: null })
                  }
                >
                  <X className="h-3.5 w-3.5 mr-2" />
                  Clear
                </DropdownMenuItem>
              )}
              {SEASONS.map((season) => (
                <DropdownMenuItem
                  key={season.value}
                  onClick={() =>
                    dispatch({
                      type: "SET_SEASONAL_THEME",
                      payload: season.value,
                    })
                  }
                >
                  <span className="mr-2">{season.icon}</span>
                  {season.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Settings chip */}
          <SettingsPopover open={settingsOpen} onOpenChange={setSettingsOpen}>
            <button className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
              <SlidersHorizontal className="h-3 w-3" />
              <span>Settings</span>
            </button>
          </SettingsPopover>

          {/* Batch count chip */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                title="Variants per generation"
                className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <span>{state.batchSize} {state.batchSize === 1 ? "variant" : "variants"}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" sideOffset={4}>
              {BATCH_SIZES.map((size) => (
                <DropdownMenuItem
                  key={size}
                  onClick={() =>
                    dispatch({ type: "SET_BATCH_SIZE", payload: size })
                  }
                >
                  {size} {size === 1 ? "variant" : "variants"}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Spacer */}
          <div className="flex-1" />

          {/* Credit cost indicator */}
          {!state.generating && canSend && (
            <span className="text-xs text-muted-foreground mr-1">
              {state.pendingUpscale ? "1 credit" : `${state.batchSize} ${state.batchSize === 1 ? "credit" : "credits"}`}
            </span>
          )}

          {/* Credit warning (inline, subtle) */}
          {canSend && usage && usage.remaining < state.batchSize && (
            <span className="text-[11px] text-amber-400 mr-1">
              {usage.remaining} credits left
            </span>
          )}

          {/* Send / Stop */}
          {state.generating ? (
            <button
              onClick={onCancel}
              className="shrink-0 flex h-7 w-7 items-center justify-center rounded-lg bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors"
              title="Stop generation"
            >
              <Square className="h-3 w-3 fill-current" />
            </button>
          ) : (
            <button
              onClick={handleSend}
              disabled={!canSend}
              title="Send (Enter)"
              className={`shrink-0 flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                canSend
                  ? "bg-primary text-primary-foreground hover:bg-primary/90"
                  : "bg-muted text-muted-foreground cursor-not-allowed"
              }${cooldown && !state.generating ? " opacity-50" : ""}`}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

    </div>
  );
}
