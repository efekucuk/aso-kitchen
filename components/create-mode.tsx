"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Link, PenLine } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { APP_CATEGORIES } from "@/lib/types";
import type { CreateSource, AppData } from "@/lib/types";

const STYLE_PRESETS = [
  { id: "flat", label: "Flat", description: "Clean & modern" },
  { id: "3d", label: "3D", description: "Rich & dimensional" },
  { id: "glassmorphism", label: "Glass", description: "Frosted & translucent" },
  { id: "pixel-art", label: "Pixel", description: "Retro & nostalgic" },
];

interface CreateFormProps {
  appName: string;
  onAppNameChange: (name: string) => void;
  appDescription: string;
  onAppDescriptionChange: (desc: string) => void;
  genre: string;
  onGenreChange: (genre: string) => void;
  stylePreferences: string;
  onStylePreferencesChange: (style: string) => void;
  stylePreset: string;
  onStylePresetChange: (preset: string) => void;
}

export function CreateMode({
  appName,
  onAppNameChange,
  appDescription,
  onAppDescriptionChange,
  genre,
  onGenreChange,
  stylePreferences,
  onStylePreferencesChange,
  stylePreset,
  onStylePresetChange,
}: CreateFormProps) {
  const [source, setSource] = useState<CreateSource>("manual");
  const [urlInput, setUrlInput] = useState("");
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customCategory, setCustomCategory] = useState(false);

  const handleFetchUrl = async () => {
    if (!urlInput.trim()) return;
    setFetching(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/lookup?url=${encodeURIComponent(urlInput)}`
      );
      const data: AppData & { error?: string } = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch");
      onAppNameChange(data.name);
      onAppDescriptionChange(data.description?.slice(0, 500) || "");
      onGenreChange(data.genre);
      setCustomCategory(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch app");
    } finally {
      setFetching(false);
    }
  };

  const handleStylePresetClick = (presetId: string) => {
    if (stylePreset === presetId) {
      // Deselect — clear both preset and custom text
      onStylePresetChange("");
      onStylePreferencesChange("");
    } else {
      onStylePresetChange(presetId);
      onStylePreferencesChange("");
    }
  };

  const handleCategoryChange = (value: string) => {
    if (value === "__other") {
      setCustomCategory(true);
      onGenreChange("");
    } else {
      setCustomCategory(false);
      onGenreChange(value);
    }
  };

  const isKnownCategory = APP_CATEGORIES.includes(
    genre as (typeof APP_CATEGORIES)[number]
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.15 }}
      className="space-y-4"
    >
      <div className="space-y-2">
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          <button
            onClick={() => setSource("manual")}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium transition-colors ${
              source === "manual"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <PenLine className="h-3.5 w-3.5" />
            Describe
          </button>
          <button
            onClick={() => setSource("url")}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium transition-colors ${
              source === "url"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Link className="h-3.5 w-3.5" />
            App Store
          </button>
        </div>

        <AnimatePresence mode="wait">
          {source === "url" && (
            <motion.div
              key="url"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.15 }}
              className="overflow-hidden"
            >
              <div className="flex gap-2 pt-1">
                <Input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://apps.apple.com/app/..."
                  className="flex-1 text-sm"
                  onKeyDown={(e) => e.key === "Enter" && handleFetchUrl()}
                />
                <Button
                  onClick={handleFetchUrl}
                  disabled={fetching || !urlInput.trim()}
                  size="sm"
                  className="px-3 shrink-0"
                >
                  {fetching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Fetch"
                  )}
                </Button>
              </div>
              {error && (
                <p className="text-xs text-destructive mt-1.5">{error}</p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="space-y-3">
        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">
            App Name
          </label>
          <Input
            value={appName}
            onChange={(e) => onAppNameChange(e.target.value)}
            placeholder="My Awesome App"
            className="text-sm"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">
            Description
          </label>
          <Textarea
            value={appDescription}
            onChange={(e) => onAppDescriptionChange(e.target.value)}
            placeholder="A fitness app that helps users track workouts..."
            rows={3}
            className="resize-none text-sm"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">
            Category
          </label>
          {customCategory ? (
            <div className="flex gap-2">
              <Input
                value={genre}
                onChange={(e) => onGenreChange(e.target.value)}
                placeholder="Enter category..."
                className="text-sm flex-1"
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCustomCategory(false);
                  onGenreChange("");
                }}
                className="px-2 shrink-0 text-xs"
              >
                List
              </Button>
            </div>
          ) : (
            <Select
              value={isKnownCategory ? genre : ""}
              onValueChange={handleCategoryChange}
            >
              <SelectTrigger className="w-full text-sm">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {APP_CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
                <SelectItem value="__other">Other...</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">
            Style{" "}
            <span className="text-muted-foreground font-normal">optional</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            {STYLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                onClick={() => handleStylePresetClick(preset.id)}
                className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  stylePreset === preset.id
                    ? "border-foreground/30 bg-accent"
                    : "border-border bg-background hover:bg-accent/50"
                }`}
              >
                <p
                  className={`text-xs font-medium ${
                    stylePreset === preset.id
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
          {!stylePreset && (
            <Input
              value={stylePreferences}
              onChange={(e) => onStylePreferencesChange(e.target.value)}
              placeholder="Or describe a custom style..."
              className="text-sm"
            />
          )}
        </div>
      </div>
    </motion.div>
  );
}
