"use client";

import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { WorkspaceToolbar } from "@/components/workspace-toolbar";
import { ConfigPanel } from "@/components/config-panel";
import { Canvas } from "@/components/canvas";
import { useHistory } from "@/lib/use-history";
import { useGeneration } from "@/lib/use-generation";
import { generateItemLabel, generateThumbnail } from "@/lib/storage";
import { downloadAllAsZip, exportPack } from "@/lib/export";
import type {
  Mode,
  BatchSize,
  Theme,
  Resolution,
  HistoryItem,
  HistoryResult,
  GenerateParams,
} from "@/lib/types";
import type { ReferenceImage } from "@/components/reference-images";

export function IconForge() {
  // Navigation
  const [mode, setMode] = useState<Mode>("create");
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);

  // Remix state
  const [remixImageUrl, setRemixImageUrl] = useState<string | null>(null);
  const [remixPrompt, setRemixPrompt] = useState("");

  // LiveOps state
  const [liveopsImageUrl, setLiveopsImageUrl] = useState<string | null>(null);
  const [liveopsTheme, setLiveopsTheme] = useState<Theme>("holiday");

  // Create state
  const [appName, setAppName] = useState("");
  const [appDescription, setAppDescription] = useState("");
  const [genre, setGenre] = useState("");
  const [stylePreferences, setStylePreferences] = useState("");
  const [stylePreset, setStylePreset] = useState("");

  // Brand colors
  const [brandColors, setBrandColors] = useState<string[]>([]);

  // Reference images
  const [referenceImages, setReferenceImages] = useState<ReferenceImage[]>([]);

  // Shared
  const [batchSize, setBatchSize] = useState<BatchSize>(2);

  // Preview
  const [showPreview, setShowPreview] = useState(false);

  // Refine compare source
  const [refineCompareSource, setRefineCompareSource] = useState<{
    imageUrl: string;
    label: string;
  } | null>(null);
  const [refiningIndex, setRefiningIndex] = useState<number | null>(null);

  // Hooks
  const {
    history,
    addToHistory,
    deleteFromHistory,
    toggleFavorite,
    updateHistoryItem,
  } = useHistory();
  const {
    results,
    generating,
    error,
    removingBgIndex,
    generate,
    retrySingle,
    refineSingle,
    removeBg,
    upscale,
    loadResults,
  } = useGeneration();

  // Compare source — derived from mode
  const compareSource = useMemo(() => {
    // Inline refine compare takes priority
    if (refineCompareSource) return refineCompareSource;
    // Mode-based compare
    if (mode === "remix" && remixImageUrl) {
      return { imageUrl: remixImageUrl, label: "Original" };
    }
    if (mode === "liveops" && liveopsImageUrl) {
      return { imageUrl: liveopsImageUrl, label: "Original" };
    }
    return null;
  }, [mode, remixImageUrl, liveopsImageUrl, refineCompareSource]);

  // Build current params (used for retry)
  const buildCurrentParams = useCallback((): GenerateParams => {
    const params: GenerateParams = {
      mode,
      batchSize,
      resolution: "1K",
    };

    if (mode === "remix") {
      params.prompt = remixPrompt.trim();
      params.imageUrl = remixImageUrl!;
    } else if (mode === "liveops") {
      params.theme = liveopsTheme;
      params.imageUrl = liveopsImageUrl!;
    } else if (mode === "create") {
      params.appName = appName.trim();
      params.appDescription = appDescription.trim();
      params.genre = genre || "General";
      // Send preset ID as stylePreferences — prompts.ts resolves it to the full fragment
      params.stylePreferences = stylePreset || stylePreferences.trim() || undefined;
    }

    if (brandColors.length > 0) {
      params.brandColors = brandColors;
    }

    if (referenceImages.length > 0) {
      params.referenceImages = referenceImages.map((r) => r.url);
    }

    return params;
  }, [
    mode,
    batchSize,
    remixPrompt,
    remixImageUrl,
    liveopsTheme,
    liveopsImageUrl,
    appName,
    appDescription,
    genre,
    stylePreset,
    stylePreferences,
    brandColors,
    referenceImages,
  ]);

  // Build prompt for current mode (used by upscale to re-run with same prompt)
  const getCurrentPrompt = useCallback(() => {
    if (mode === "remix") return remixPrompt;
    if (mode === "create") return `${appName} - ${appDescription}`;
    return "";
  }, [mode, remixPrompt, appName, appDescription]);

  const canGenerate = (() => {
    if (generating) return false;
    if (mode === "remix")
      return !!remixImageUrl && remixPrompt.trim().length > 0;
    if (mode === "liveops") return !!liveopsImageUrl;
    if (mode === "create")
      return appName.trim().length > 0 && appDescription.trim().length > 0;
    return false;
  })();

  const handleGenerate = async () => {
    setShowPreview(false);
    setRefineCompareSource(null);
    const params = buildCurrentParams();
    const genResults = await generate(params);
    if (!genResults) return;

    // Save to history
    const succeeded = genResults.filter(
      (r) => r.status === "succeeded" && r.imageUrl
    );
    if (succeeded.length === 0) return;

    // Generate thumbnails
    const historyResults: HistoryResult[] = await Promise.all(
      succeeded.map(async (r) => {
        let thumb: string | undefined;
        try {
          thumb = await generateThumbnail(r.imageUrl!);
        } catch {
          // skip thumbnail
        }
        return {
          imageUrl: r.imageUrl!,
          thumbnailDataUrl: thumb,
          resolution: "1K" as Resolution,
        };
      })
    );

    const newItem: HistoryItem = {
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      mode,
      input: {
        batchSize,
        resolution: "1K",
        prompt: mode === "remix" ? remixPrompt : undefined,
        sourceImageUrl:
          mode === "remix"
            ? remixImageUrl || undefined
            : mode === "liveops"
            ? liveopsImageUrl || undefined
            : undefined,
        theme: mode === "liveops" ? liveopsTheme : undefined,
        appName: mode === "create" ? appName : undefined,
        appDescription: mode === "create" ? appDescription : undefined,
        genre: mode === "create" ? genre : undefined,
        stylePreferences:
          mode === "create" ? stylePreferences : undefined,
        brandColors: brandColors.length > 0 ? brandColors : undefined,
        referenceImages: referenceImages.length > 0 ? referenceImages.map((r) => r.url) : undefined,
      },
      results: historyResults,
      label: "",
      favorite: false,
    };
    newItem.label = generateItemLabel(newItem);
    addToHistory(newItem);
    setActiveHistoryId(newItem.id);
  };

  const handleUpscale = async (
    resultIndex: number,
    resolution: Resolution
  ) => {
    const prompt = getCurrentPrompt();
    const result = results[resultIndex];
    if (!result?.imageUrl) return;

    const upscaled = await upscale(
      result.imageUrl,
      prompt,
      resolution,
      resultIndex
    );

    // Update history item if active
    if (upscaled?.imageUrl && activeHistoryId) {
      updateHistoryItem(activeHistoryId, (item) => {
        const updated = [...item.results];
        if (updated[resultIndex]) {
          updated[resultIndex] = {
            ...updated[resultIndex],
            imageUrl: upscaled.imageUrl!,
            resolution,
          };
        }
        return { ...item, results: updated };
      });
    }
  };

  const handleRetry = (index: number) => {
    const params = buildCurrentParams();
    retrySingle(index, params);
  };

  const handleRemoveBg = (index: number) => {
    removeBg(index);
  };

  const handleDownloadAll = async () => {
    const images = results
      .map((r, i) => ({ imageUrl: r.imageUrl!, index: i }))
      .filter((r) => r.imageUrl);
    if (images.length > 0) {
      await downloadAllAsZip(images);
    }
  };

  const handleExportSizes = async (index: number, packId: string) => {
    const result = results[index];
    if (result?.imageUrl) {
      await exportPack(result.imageUrl, packId, appName || undefined);
    }
  };

  const handleInlineRefine = async (
    resultIndex: number,
    instructions: string
  ) => {
    const currentResult = results[resultIndex];
    if (!currentResult?.imageUrl) return;

    const originalImageUrl = currentResult.imageUrl;
    setRefiningIndex(resultIndex);

    // Set compare source to show pre-refinement image
    setRefineCompareSource({
      imageUrl: originalImageUrl,
      label: "Before Refinement",
    });

    const params: GenerateParams = {
      mode: "remix",
      batchSize: 1,
      resolution: "1K",
      imageUrl: originalImageUrl,
      prompt: instructions,
      brandColors: brandColors.length > 0 ? brandColors : undefined,
    };

    const result = await refineSingle(resultIndex, params);
    setRefiningIndex(null);

    // Create history item for the refinement
    if (result?.status === "succeeded" && result.imageUrl) {
      let thumb: string | undefined;
      try {
        thumb = await generateThumbnail(result.imageUrl);
      } catch {
        // skip
      }

      const newItem: HistoryItem = {
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        mode: "remix",
        input: {
          batchSize: 1,
          resolution: "1K",
          prompt: instructions,
          sourceImageUrl: originalImageUrl,
          refinedFromImageUrl: originalImageUrl,
          brandColors: brandColors.length > 0 ? brandColors : undefined,
        },
        results: [
          {
            imageUrl: result.imageUrl,
            thumbnailDataUrl: thumb,
            resolution: "1K",
          },
        ],
        label: `Refined: ${instructions.slice(0, 40)}`,
        favorite: false,
      };
      addToHistory(newItem);
      setActiveHistoryId(newItem.id);
    }
  };

  const handleQuickStart = (preset: {
    mode: Mode;
    appName?: string;
    appDescription?: string;
    genre?: string;
  }) => {
    setMode(preset.mode);
    if (preset.appName) setAppName(preset.appName);
    if (preset.appDescription) setAppDescription(preset.appDescription);
    if (preset.genre) setGenre(preset.genre);
    setActiveHistoryId(null);
    loadResults([]);
  };

  const handleSelectHistory = (id: string) => {
    const item = history.find((h) => h.id === id);
    if (!item) return;

    setActiveHistoryId(id);
    setMode(item.mode);
    setShowPreview(false);
    setRefineCompareSource(null);

    // Restore form state
    if (item.mode === "remix") {
      setRemixImageUrl(item.input.sourceImageUrl || null);
      setRemixPrompt(item.input.prompt || "");
    } else if (item.mode === "liveops") {
      setLiveopsImageUrl(item.input.sourceImageUrl || null);
      setLiveopsTheme(item.input.theme || "holiday");
    } else if (item.mode === "create") {
      setAppName(item.input.appName || "");
      setAppDescription(item.input.appDescription || "");
      setGenre(item.input.genre || "");
      setStylePreferences(item.input.stylePreferences || "");
    }
    setBatchSize(item.input.batchSize);
    setBrandColors(item.input.brandColors || []);
    setReferenceImages(
      item.input.referenceImages
        ? item.input.referenceImages.map((url) => ({ url }))
        : []
    );

    // Load results
    loadResults(
      item.results.map((r) => ({
        imageUrl: r.imageUrl,
        status: "succeeded" as const,
        resolution: r.resolution,
      }))
    );
  };

  const handleNewGeneration = useCallback(() => {
    setActiveHistoryId(null);
    setRemixImageUrl(null);
    setRemixPrompt("");
    setLiveopsImageUrl(null);
    setLiveopsTheme("holiday");
    setAppName("");
    setAppDescription("");
    setGenre("");
    setStylePreferences("");
    setStylePreset("");
    setBrandColors([]);
    setReferenceImages([]);
    setBatchSize(2);
    setShowPreview(false);
    setRefineCompareSource(null);
    setRefiningIndex(null);
    loadResults([]);
  }, [loadResults]);

  // Keyboard shortcuts — use refs to avoid stale closures
  const canGenerateRef = useRef(canGenerate);
  const handleGenerateRef = useRef(handleGenerate);

  useEffect(() => {
    canGenerateRef.current = canGenerate;
    handleGenerateRef.current = handleGenerate;
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key === "Enter" && canGenerateRef.current) {
        e.preventDefault();
        handleGenerateRef.current();
      }
      if (meta && e.key === "n") {
        e.preventDefault();
        handleNewGeneration();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleNewGeneration]);

  return (
    <SidebarProvider>
      <div className="flex h-screen w-full overflow-hidden">
        <AppSidebar
          history={history}
          activeId={activeHistoryId}
          onSelect={handleSelectHistory}
          onNewGeneration={handleNewGeneration}
          onDelete={deleteFromHistory}
          onToggleFavorite={toggleFavorite}
        />

        <SidebarInset className="flex flex-col flex-1 min-w-0">
          <WorkspaceToolbar mode={mode} onModeChange={setMode} />

          <div className="flex flex-col lg:flex-row flex-1 overflow-hidden">
            <ConfigPanel
              mode={mode}
              remixImageUrl={remixImageUrl}
              onRemixImageChange={setRemixImageUrl}
              remixPrompt={remixPrompt}
              onRemixPromptChange={setRemixPrompt}
              liveopsImageUrl={liveopsImageUrl}
              onLiveopsImageChange={setLiveopsImageUrl}
              liveopsTheme={liveopsTheme}
              onLiveopsThemeChange={setLiveopsTheme}
              appName={appName}
              onAppNameChange={setAppName}
              appDescription={appDescription}
              onAppDescriptionChange={setAppDescription}
              genre={genre}
              onGenreChange={setGenre}
              stylePreferences={stylePreferences}
              onStylePreferencesChange={setStylePreferences}
              stylePreset={stylePreset}
              onStylePresetChange={setStylePreset}
              brandColors={brandColors}
              onBrandColorsChange={setBrandColors}
              referenceImages={referenceImages}
              onReferenceImagesChange={setReferenceImages}
              batchSize={batchSize}
              onBatchSizeChange={setBatchSize}
              generating={generating}
              canGenerate={canGenerate}
              onGenerate={handleGenerate}
            />

            <Canvas
              results={results}
              generating={generating}
              error={error}
              onUpscale={handleUpscale}
              onRetry={handleRetry}
              onRemoveBg={handleRemoveBg}
              onExportSizes={handleExportSizes}
              onInlineRefine={handleInlineRefine}
              onDownloadAll={handleDownloadAll}
              removingBgIndex={removingBgIndex}
              refiningIndex={refiningIndex}
              compareSource={compareSource}
              onDismissCompare={() => setRefineCompareSource(null)}
              showPreview={showPreview}
              onShowPreviewChange={setShowPreview}
              previewAppName={appName || undefined}
              previewGenre={genre || undefined}
              onQuickStart={handleQuickStart}
            />
          </div>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
