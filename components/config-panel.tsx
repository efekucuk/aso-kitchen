"use client";

import { useState, useCallback } from "react";
import { RemixMode } from "@/components/remix-mode";
import { LiveOpsMode } from "@/components/liveops-mode";
import { CreateMode } from "@/components/create-mode";
import { BatchSelector } from "@/components/batch-selector";
import { BrandColors } from "@/components/brand-colors";
import { ReferenceImages, type ReferenceImage } from "@/components/reference-images";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Sparkles } from "lucide-react";
import { AnimatePresence } from "motion/react";
import type { Mode, BatchSize, Theme } from "@/lib/types";

interface ConfigPanelProps {
  mode: Mode;
  remixImageUrl: string | null;
  onRemixImageChange: (url: string | null) => void;
  remixPrompt: string;
  onRemixPromptChange: (p: string) => void;
  liveopsImageUrl: string | null;
  onLiveopsImageChange: (url: string | null) => void;
  liveopsTheme: Theme;
  onLiveopsThemeChange: (t: Theme) => void;
  appName: string;
  onAppNameChange: (n: string) => void;
  appDescription: string;
  onAppDescriptionChange: (d: string) => void;
  genre: string;
  onGenreChange: (g: string) => void;
  stylePreferences: string;
  onStylePreferencesChange: (s: string) => void;
  stylePreset: string;
  onStylePresetChange: (p: string) => void;
  brandColors: string[];
  onBrandColorsChange: (colors: string[]) => void;
  referenceImages: ReferenceImage[];
  onReferenceImagesChange: (images: ReferenceImage[]) => void;
  batchSize: BatchSize;
  onBatchSizeChange: (s: BatchSize) => void;
  generating: boolean;
  canGenerate: boolean;
  onGenerate: () => void;
}

export function ConfigPanel({
  mode,
  remixImageUrl,
  onRemixImageChange,
  remixPrompt,
  onRemixPromptChange,
  liveopsImageUrl,
  onLiveopsImageChange,
  liveopsTheme,
  onLiveopsThemeChange,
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
  brandColors,
  onBrandColorsChange,
  referenceImages,
  onReferenceImagesChange,
  batchSize,
  onBatchSizeChange,
  generating,
  canGenerate,
  onGenerate,
}: ConfigPanelProps) {
  const [cooldown, setCooldown] = useState(false);

  // Wrap onGenerate to add a 2s cooldown after clicking
  const handleGenerate = useCallback(() => {
    onGenerate();
    setCooldown(true);
    setTimeout(() => setCooldown(false), 2000);
  }, [onGenerate]);

  const buttonDisabled = !canGenerate || cooldown;

  return (
    <div className="w-full lg:w-[380px] shrink-0 border-b lg:border-b-0 lg:border-r border-border flex flex-col bg-card/50 max-h-[55vh] lg:max-h-none">
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-4">
          <AnimatePresence mode="wait">
            {mode === "remix" && (
              <RemixMode
                key="remix"
                imageUrl={remixImageUrl}
                onImageChange={onRemixImageChange}
                prompt={remixPrompt}
                onPromptChange={onRemixPromptChange}
              />
            )}
            {mode === "liveops" && (
              <LiveOpsMode
                key="liveops"
                imageUrl={liveopsImageUrl}
                onImageChange={onLiveopsImageChange}
                theme={liveopsTheme}
                onThemeChange={onLiveopsThemeChange}
              />
            )}
            {mode === "create" && (
              <CreateMode
                key="create"
                appName={appName}
                onAppNameChange={onAppNameChange}
                appDescription={appDescription}
                onAppDescriptionChange={onAppDescriptionChange}
                genre={genre}
                onGenreChange={onGenreChange}
                stylePreferences={stylePreferences}
                onStylePreferencesChange={onStylePreferencesChange}
                stylePreset={stylePreset}
                onStylePresetChange={onStylePresetChange}
              />
            )}
          </AnimatePresence>

          <div className="border-t border-border pt-4 space-y-4">
            <BrandColors
              colors={brandColors}
              onChange={onBrandColorsChange}
            />
            <ReferenceImages
              images={referenceImages}
              onChange={onReferenceImagesChange}
            />
          </div>
        </div>
      </ScrollArea>

      <div className="border-t border-border p-4 space-y-3">
        <BatchSelector value={batchSize} onChange={onBatchSizeChange} />
        <Button
          onClick={handleGenerate}
          disabled={buttonDisabled}
          className="w-full h-10 text-sm font-medium active:scale-[0.98] transition-all"
        >
          {generating ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <Sparkles className="mr-2 h-4 w-4" />
              Generate
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
