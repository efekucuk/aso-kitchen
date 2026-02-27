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
  Settings,
  Snowflake,
  Ghost,
  Heart,
  Sun,
  PartyPopper,
} from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/lib/workspace-context";
import type { Theme, AppData } from "@/lib/types";

const SEASONS: { value: Theme; label: string; icon: React.ReactNode }[] = [
  { value: "holiday", label: "Holiday", icon: <Snowflake className="h-3.5 w-3.5" /> },
  { value: "halloween", label: "Halloween", icon: <Ghost className="h-3.5 w-3.5" /> },
  { value: "valentines", label: "Valentine's", icon: <Heart className="h-3.5 w-3.5" /> },
  { value: "summer", label: "Summer", icon: <Sun className="h-3.5 w-3.5" /> },
  { value: "newyear", label: "New Year", icon: <PartyPopper className="h-3.5 w-3.5" /> },
];

interface ComposerProps {
  onSend: () => void;
  onCancel?: () => void;
  hasResults: boolean;
}

export function Composer({ onSend, onCancel, hasResults }: ComposerProps) {
  const [state, dispatch] = useWorkspace();
  const [showUrlInput, setShowUrlInput] = useState(false);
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
      (state.attachedImage && state.seasonalTheme));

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
        dispatch({
          type: "ATTACH_IMAGE",
          payload: { url: e.target?.result as string, source: "upload" },
        });
      };
      reader.readAsDataURL(file);
    },
    [dispatch]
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
      setUrlInput("");
      setShowUrlInput(false);
    } catch (err) {
      toast.error("Failed to fetch app", {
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

  const placeholder = hasResults
    ? "Refine these results..."
    : "Describe the icon you want...";

  return (
    <div
      className="border-t border-border bg-background px-4 py-3 space-y-2"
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

      {/* Main input row */}
      <div
        className={`flex items-end gap-2 rounded-xl border px-3 py-2 transition-colors ${
          isDragging
            ? "border-primary bg-primary/5"
            : "border-border bg-card/50"
        }`}
        onPaste={handlePaste}
      >
        {/* Attach button */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="shrink-0 mb-0.5 flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
              <Plus className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" sideOffset={8}>
            <DropdownMenuItem onClick={() => fileRef.current?.click()}>
              <Upload className="h-3.5 w-3.5 mr-2" />
              Upload image
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShowUrlInput(true)}>
              <Link className="h-3.5 w-3.5 mr-2" />
              App Store URL
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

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

        {/* Attached image thumbnail */}
        {state.attachedImage && (
          <div className="relative shrink-0 mb-0.5 group">
            <img
              src={state.attachedImage.thumbUrl || state.attachedImage.url}
              alt="Attached"
              className="h-10 w-10 rounded-lg object-cover border border-border"
            />
            <button
              onClick={() => dispatch({ type: "CLEAR_ATTACHMENT" })}
              className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-muted border border-border text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </div>
        )}

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={state.inputText}
          onChange={(e) =>
            dispatch({ type: "SET_INPUT_TEXT", payload: e.target.value })
          }
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
          className="flex-1 resize-none bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none min-h-[28px] py-1"
        />

        {/* Send / Stop button */}
        {state.generating ? (
          <button
            onClick={onCancel}
            className="shrink-0 mb-0.5 flex h-7 w-7 items-center justify-center rounded-lg bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors"
            title="Stop generation"
          >
            <Square className="h-3 w-3 fill-current" />
          </button>
        ) : (
          <button
            onClick={handleSend}
            disabled={!canSend}
            className={`shrink-0 mb-0.5 flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
              canSend
                ? "bg-primary text-primary-foreground hover:bg-primary/90"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            }`}
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Quick action chips */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {/* Season dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                state.seasonalTheme
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground/30"
              }`}
            >
              <Snowflake className="h-3 w-3" />
              {state.seasonalTheme
                ? SEASONS.find((s) => s.value === state.seasonalTheme)?.label
                : "Liveops"}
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

        {/* Settings gear */}
        <SettingsPopover open={settingsOpen} onOpenChange={setSettingsOpen}>
          <button className="flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-muted-foreground/30 transition-colors">
            <Settings className="h-3 w-3" />
            Settings
          </button>
        </SettingsPopover>
      </div>
    </div>
  );
}
