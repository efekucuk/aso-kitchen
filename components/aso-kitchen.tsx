"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Workspace } from "@/components/workspace";
import {
  WorkspaceProvider,
  useWorkspace,
} from "@/lib/workspace-context";
import { useHistoryV2 } from "@/lib/use-history-v2";
import { useGeneration } from "@/lib/use-generation";
import { inferGenerateParams, isRefinement } from "@/lib/infer-mode";
import { generateItemLabel, generateThumbnail } from "@/lib/storage";
import { downloadAllAsZip, exportPack } from "@/lib/export";
import { UsageDialog } from "@/components/usage-dialog";
import type {
  Resolution,
  HistoryItem,
  HistoryResult,
  GenerateParams,
} from "@/lib/types";

const TOOL_LABELS: Record<string, string> = {
  icons: "Icons",
  screenshots: "Screenshots",
  description: "Description",
};

function ASOKitchenInner() {
  const [state, dispatch] = useWorkspace();
  const [headerUsageOpen, setHeaderUsageOpen] = useState(false);
  const [headerCredits, setHeaderCredits] = useState<number | null>(null);

  // Fetch credit count for header display
  useEffect(() => {
    fetch("/api/usage")
      .then((r) => r.json())
      .then((data) => {
        if (data.credits) setHeaderCredits(data.credits.remaining);
      })
      .catch(() => {});
  }, []);

  const {
    history,
    addToHistory,
    deleteFromHistory,
    toggleFavorite,
    updateHistoryItem,
  } = useHistoryV2();

  const genHook = useGeneration();
  const {
    results: genResults,
    generating: genGenerating,
    error: genError,
    removingBgIndex: genRemovingBgIndex,
  } = genHook;

  useEffect(() => {
    dispatch({ type: "SET_RESULTS", payload: genResults });
  }, [genResults, dispatch]);

  useEffect(() => {
    dispatch({ type: "SET_GENERATING", payload: genGenerating });
  }, [genGenerating, dispatch]);

  useEffect(() => {
    dispatch({ type: "SET_ERROR", payload: genError });
  }, [genError, dispatch]);

  useEffect(() => {
    dispatch({ type: "SET_REMOVING_BG_INDEX", payload: genRemovingBgIndex });
  }, [genRemovingBgIndex, dispatch]);

  const handleGenerate = useCallback(async () => {
    dispatch({ type: "SET_SHOW_PREVIEW", payload: false });

    const refinement = isRefinement(state);
    if (refinement) {
      const firstSucceeded = state.results.find(
        (r) => r.status === "succeeded" && r.imageUrl
      );
      if (firstSucceeded?.imageUrl) {
        dispatch({
          type: "SET_COMPARE_SOURCE",
          payload: {
            imageUrl: firstSucceeded.imageUrl,
            label: "Before Refinement",
          },
        });
      }
    } else {
      dispatch({ type: "SET_COMPARE_SOURCE", payload: null });
    }

    // Build compare source for image-based modes
    if (!refinement && state.attachedImage) {
      dispatch({
        type: "SET_COMPARE_SOURCE",
        payload: {
          imageUrl: state.attachedImage.url,
          label: "Original",
        },
      });
    }

    const params = inferGenerateParams(state);
    const results = await genHook.generate(params);
    if (!results) return;

    // Save to history
    const succeeded = results.filter(
      (r) => r.status === "succeeded" && r.imageUrl
    );
    if (succeeded.length === 0) return;

    const historyResults: HistoryResult[] = await Promise.all(
      succeeded.map(async (r) => {
        let thumb: string | undefined;
        try {
          thumb = await generateThumbnail(r.imageUrl!);
        } catch {
          // skip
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
      mode: params.mode,
      tool: "icons",
      input: {
        batchSize: params.batchSize,
        resolution: "1K",
        prompt: params.prompt || state.inputText || undefined,
        sourceImageUrl: params.imageUrl,
        theme: params.mode === "liveops" ? (params.theme as HistoryItem["input"]["theme"]) : undefined,
        appName: params.appName,
        appDescription: params.appDescription,
        genre: params.genre,
        stylePreferences: params.stylePreferences,
        brandColors: state.brandColors.length > 0 ? state.brandColors : undefined,
        referenceImages:
          state.referenceImages.length > 0
            ? state.referenceImages.map((r) => r.url)
            : undefined,
        refinedFromImageUrl: refinement
          ? state.results.find((r) => r.status === "succeeded")?.imageUrl
          : undefined,
      },
      results: historyResults,
      label: "",
      favorite: false,
    };
    newItem.label = generateItemLabel(newItem);
    addToHistory(newItem);
    dispatch({ type: "SET_ACTIVE_HISTORY_ID", payload: newItem.id });

    // Clear input after successful generation
    dispatch({ type: "SET_INPUT_TEXT", payload: "" });
  }, [state, genHook, addToHistory, dispatch]);

  const handleUpscale = useCallback(
    async (resultIndex: number, resolution: Resolution) => {
      const result = state.results[resultIndex];
      if (!result?.imageUrl) return;

      const prompt = state.inputText || "";
      const upscaled = await genHook.upscale(
        result.imageUrl,
        prompt,
        resolution,
        resultIndex
      );

      if (upscaled?.imageUrl && state.activeHistoryId) {
        updateHistoryItem(state.activeHistoryId, (item) => {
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
    },
    [state.results, state.inputText, state.activeHistoryId, genHook, updateHistoryItem]
  );

  const handleRetry = useCallback(
    (index: number) => {
      const params = inferGenerateParams(state);
      genHook.retrySingle(index, params);
    },
    [state, genHook]
  );

  const handleRemoveBg = useCallback(
    (index: number) => {
      genHook.removeBg(index);
    },
    [genHook]
  );

  const handleDownloadAll = useCallback(async () => {
    const images = state.results
      .filter((r) => r.imageUrl)
      .map((r, i) => ({ imageUrl: r.imageUrl!, index: i }));
    if (images.length > 0) {
      await downloadAllAsZip(images);
    }
  }, [state.results]);

  const handleExportSizes = useCallback(
    async (index: number, packId: string) => {
      const result = state.results[index];
      if (result?.imageUrl) {
        await exportPack(
          result.imageUrl,
          packId,
          state.attachedAppData?.name || undefined
        );
      }
    },
    [state.results, state.attachedAppData]
  );

  const handleInlineRefine = useCallback(
    async (resultIndex: number, instructions: string) => {
      const currentResult = state.results[resultIndex];
      if (!currentResult?.imageUrl) return;

      const originalImageUrl = currentResult.imageUrl;
      dispatch({ type: "SET_REFINING_INDEX", payload: resultIndex });
      dispatch({
        type: "SET_COMPARE_SOURCE",
        payload: { imageUrl: originalImageUrl, label: "Before Refinement" },
      });

      const params: GenerateParams = {
        mode: "remix",
        batchSize: 1,
        resolution: "1K",
        imageUrl: originalImageUrl,
        prompt: instructions,
        brandColors:
          state.brandColors.length > 0 ? state.brandColors : undefined,
      };

      const result = await genHook.refineSingle(resultIndex, params);
      dispatch({ type: "SET_REFINING_INDEX", payload: null });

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
          tool: "icons",
          input: {
            batchSize: 1,
            resolution: "1K",
            prompt: instructions,
            sourceImageUrl: originalImageUrl,
            refinedFromImageUrl: originalImageUrl,
            brandColors:
              state.brandColors.length > 0 ? state.brandColors : undefined,
          },
          results: [
            {
              imageUrl: result.imageUrl,
              thumbnailDataUrl: thumb,
              resolution: "1K",
            },
          ],
          label: instructions.slice(0, 50),
          favorite: false,
        };
        addToHistory(newItem);
        dispatch({ type: "SET_ACTIVE_HISTORY_ID", payload: newItem.id });
      }
    },
    [state.results, state.brandColors, genHook, addToHistory, dispatch]
  );

  const handleSelectHistory = useCallback(
    (id: string) => {
      const item = history.find((h) => h.id === id);
      if (!item) return;

      dispatch({ type: "SET_ACTIVE_HISTORY_ID", payload: id });
      dispatch({ type: "SET_SHOW_PREVIEW", payload: false });
      dispatch({ type: "SET_COMPARE_SOURCE", payload: null });
      dispatch({
        type: "SET_INPUT_TEXT",
        payload: item.input.prompt || "",
      });

      // Restore attached image
      if (item.input.sourceImageUrl) {
        dispatch({
          type: "ATTACH_IMAGE",
          payload: { url: item.input.sourceImageUrl, source: "appstore" },
        });
      } else {
        dispatch({ type: "CLEAR_ATTACHMENT" });
      }

      // Restore options
      dispatch({
        type: "SET_BATCH_SIZE",
        payload: item.input.batchSize,
      });
      dispatch({
        type: "SET_BRAND_COLORS",
        payload: item.input.brandColors || [],
      });
      dispatch({
        type: "SET_REFERENCE_IMAGES",
        payload: item.input.referenceImages
          ? item.input.referenceImages.map((url) => ({ url }))
          : [],
      });
      dispatch({
        type: "SET_SEASONAL_THEME",
        payload: item.input.theme || null,
      });

      // Load results
      genHook.loadResults(
        item.results.map((r) => ({
          imageUrl: r.imageUrl,
          status: "succeeded" as const,
          resolution: r.resolution,
        }))
      );
    },
    [history, genHook, dispatch]
  );

  const handleCancel = useCallback(() => {
    genHook.cancel();
    dispatch({ type: "CANCEL_GENERATION" });
  }, [genHook, dispatch]);

  const handleNewGeneration = useCallback(() => {
    dispatch({ type: "NEW_SESSION" });
    genHook.loadResults([]);
  }, [dispatch, genHook]);

  const handleQuickAction = useCallback(
    (action: string) => {
      if (action === "create") {
        dispatch({
          type: "SET_INPUT_TEXT",
          payload: "A fitness tracking app called FitTrack",
        });
      } else if (action === "appstore") {
        window.dispatchEvent(new CustomEvent("aso-kitchen:open-url-input"));
      } else if (action === "remix") {
        window.dispatchEvent(new CustomEvent("aso-kitchen:open-file-picker"));
      } else if (action === "seasonal") {
        dispatch({ type: "SET_SEASONAL_THEME", payload: "holiday" });
      }
    },
    [dispatch]
  );

  // Keyboard shortcuts
  const handleGenerateRef = useRef(handleGenerate);
  useEffect(() => {
    handleGenerateRef.current = handleGenerate;
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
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
          activeId={state.activeHistoryId}
          onSelect={handleSelectHistory}
          onNewGeneration={handleNewGeneration}
          onDelete={deleteFromHistory}
          onToggleFavorite={toggleFavorite}
        />

        <SidebarInset className="flex flex-col flex-1 min-w-0">
          {/* Header */}
          <div className="flex items-center gap-3 border-b border-border px-4 h-13 shrink-0">
            <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
            <span className="text-sm font-semibold text-foreground">
              {TOOL_LABELS[state.activeTool]}
            </span>
            <button
              onClick={() => setHeaderUsageOpen(true)}
              className="ml-auto flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
            >
              <span className="text-primary">✦</span>
              {headerCredits !== null ? headerCredits : "..."} credits
            </button>
          </div>
          <UsageDialog open={headerUsageOpen} onOpenChange={setHeaderUsageOpen} />

          <Workspace
            onGenerate={handleGenerate}
            onCancel={handleCancel}
            onUpscale={handleUpscale}
            onRetry={handleRetry}
            onRemoveBg={handleRemoveBg}
            onExportSizes={handleExportSizes}
            onInlineRefine={handleInlineRefine}
            onDownloadAll={handleDownloadAll}
            onQuickAction={handleQuickAction}
            onSelectHistory={handleSelectHistory}
            recentHistory={history.slice(0, 6)}
          />
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}

export function ASOKitchen() {
  return (
    <WorkspaceProvider>
      <ASOKitchenInner />
    </WorkspaceProvider>
  );
}
