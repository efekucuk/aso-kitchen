"use client";

import { ResultGrid } from "@/components/result-grid";
import { EmptyCanvas } from "@/components/empty-canvas";
import { GeneratingOverlay } from "@/components/generating-overlay";
import { CompareStrip } from "@/components/compare-strip";
import { PreviewMockup } from "@/components/preview-mockup";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AlertCircle, X } from "lucide-react";
import { useState } from "react";
import type { GenerationResult, Resolution, Mode } from "@/lib/types";

interface CompareSource {
  imageUrl: string;
  label: string;
}

interface CanvasProps {
  results: GenerationResult[];
  generating?: boolean;
  error?: string | null;
  onUpscale: (index: number, resolution: Resolution) => void;
  onRetry?: (index: number) => void;
  onRemoveBg?: (index: number) => void;
  onExportSizes?: (index: number, packId: string) => void;
  onInlineRefine?: (index: number, instructions: string) => void;
  onDownloadAll?: () => void;
  removingBgIndex?: number | null;
  refiningIndex?: number | null;
  compareSource?: CompareSource | null;
  onDismissCompare?: () => void;
  showPreview: boolean;
  onShowPreviewChange: (show: boolean) => void;
  previewAppName?: string;
  previewGenre?: string;
  onQuickStart?: (preset: {
    mode: Mode;
    appName?: string;
    appDescription?: string;
    genre?: string;
  }) => void;
}

export function Canvas({
  results,
  generating,
  error,
  onUpscale,
  onRetry,
  onRemoveBg,
  onExportSizes,
  onInlineRefine,
  onDownloadAll,
  removingBgIndex,
  refiningIndex,
  compareSource,
  onDismissCompare,
  showPreview,
  onShowPreviewChange,
  previewAppName,
  previewGenre,
  onQuickStart,
}: CanvasProps) {
  const [dismissedError, setDismissedError] = useState(false);
  const [compareDismissed, setCompareDismissed] = useState(false);

  const showError = error && !dismissedError && results.length === 0;
  const hasResults = results.length > 0;
  const hasSucceeded = results.some((r) => r.status === "succeeded" && r.imageUrl);
  const firstSucceeded = results.find((r) => r.status === "succeeded" && r.imageUrl);

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {showError && (
        <div className="mx-6 mt-6 flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
          <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-destructive">
              Generation failed
            </p>
            <p className="text-sm text-destructive/80 mt-0.5">{error}</p>
          </div>
          <button
            onClick={() => setDismissedError(true)}
            className="shrink-0 text-destructive/60 hover:text-destructive transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Compare strip */}
      {hasResults && compareSource && !compareDismissed && (
        <CompareStrip
          source={compareSource}
          onDismiss={() => {
            setCompareDismissed(true);
            onDismissCompare?.();
          }}
        />
      )}

      {/* Results / Preview toggle */}
      {hasSucceeded && (
        <div className="flex justify-center pt-4 pb-1">
          <div className="inline-flex items-center rounded-lg border border-border bg-card/60 p-0.5">
            <button
              onClick={() => onShowPreviewChange(false)}
              className={`rounded-md px-4 py-2 text-xs font-medium transition-colors ${
                !showPreview
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Results
            </button>
            <button
              onClick={() => onShowPreviewChange(true)}
              className={`rounded-md px-4 py-2 text-xs font-medium transition-colors ${
                showPreview
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Preview
            </button>
          </div>
        </div>
      )}

      {generating && !hasSucceeded ? (
        <GeneratingOverlay />
      ) : results.length === 0 && !showError ? (
        <EmptyCanvas onQuickStart={onQuickStart} />
      ) : hasResults ? (
        showPreview && firstSucceeded?.imageUrl ? (
          <ScrollArea className="flex-1">
            <div className="p-4 sm:p-6 flex flex-col items-center justify-start min-h-full">
              <PreviewMockup
                iconUrl={firstSucceeded.imageUrl}
                appName={previewAppName}
                genre={previewGenre}
              />
            </div>
          </ScrollArea>
        ) : (
          <ScrollArea className="flex-1">
            <div className="p-4 sm:p-6 flex flex-col items-center justify-start min-h-full">
              <ResultGrid
                results={results}
                onUpscale={onUpscale}
                onRetry={onRetry}
                onRemoveBg={onRemoveBg}
                onExportSizes={onExportSizes}
                onInlineRefine={onInlineRefine}
                onDownloadAll={onDownloadAll}
                removingBgIndex={removingBgIndex}
                refiningIndex={refiningIndex}
              />
            </div>
          </ScrollArea>
        )
      ) : null}
    </div>
  );
}
