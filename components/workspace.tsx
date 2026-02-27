"use client";

import { useState, useRef, useEffect } from "react";
import { WelcomeScreen } from "@/components/welcome-screen";
import { GeneratingOverlay } from "@/components/generating-overlay";
import { CompareStrip } from "@/components/compare-strip";
import { ResultGrid } from "@/components/result-grid";
import { PreviewMockup } from "@/components/preview-mockup";
import { Composer } from "@/components/composer";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AlertCircle, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/lib/workspace-context";
import type { HistoryItem, Resolution } from "@/lib/types";

interface WorkspaceProps {
  onGenerate: () => void;
  onCancel: () => void;
  onUpscale: (index: number, resolution: Resolution) => void;
  onRetry: (index: number) => void;
  onRemoveBg: (index: number) => void;
  onExportSizes: (index: number, packId: string) => void;
  onInlineRefine: (index: number, instructions: string) => void;
  onDownloadAll: () => void;
  onQuickAction: (action: string) => void;
  onSelectHistory: (id: string) => void;
  recentHistory: HistoryItem[];
}

export function Workspace({
  onGenerate,
  onCancel,
  onUpscale,
  onRetry,
  onRemoveBg,
  onExportSizes,
  onInlineRefine,
  onDownloadAll,
  onQuickAction,
  onSelectHistory,
  recentHistory,
}: WorkspaceProps) {
  const [state, dispatch] = useWorkspace();
  // Track which specific error was dismissed (auto-resets for new errors)
  const [dismissedErrorMsg, setDismissedErrorMsg] = useState<string | null>(null);

  const {
    results,
    generating,
    error,
    removingBgIndex,
    refiningIndex,
    compareSource,
    showPreview,
  } = state;

  const showError = error && error !== dismissedErrorMsg;
  const hasResults = results.length > 0;

  // Toast when error occurs with existing results (so user doesn't miss it)
  const prevErrorRef = useRef<string | null>(null);
  useEffect(() => {
    if (error && error !== prevErrorRef.current && hasResults) {
      toast.error("Generation failed", { description: error });
    }
    prevErrorRef.current = error;
  }, [error, hasResults]);
  const hasSucceeded = results.some(
    (r) => r.status === "succeeded" && r.imageUrl
  );
  const firstSucceeded = results.find(
    (r) => r.status === "succeeded" && r.imageUrl
  );

  return (
    <div className="flex flex-col flex-1 min-w-0">
      {/* Error banner */}
      {showError && (
        <div className="mx-6 mt-4 flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
          <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-destructive">
              Generation failed
            </p>
            <p className="text-sm text-destructive/80 mt-0.5">{error}</p>
          </div>
          <button
            onClick={() => setDismissedErrorMsg(error)}
            className="shrink-0 text-destructive/60 hover:text-destructive transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-h-0">
        {/* Compare strip */}
        {hasResults && compareSource && (
          <CompareStrip
            source={compareSource}
            onDismiss={() =>
              dispatch({ type: "SET_COMPARE_SOURCE", payload: null })
            }
          />
        )}

        {/* Results / Preview toggle */}
        {hasSucceeded && (
          <div className="flex justify-center pt-4 pb-1">
            <div className="inline-flex items-center rounded-lg border border-border bg-card/60 p-0.5">
              <button
                onClick={() =>
                  dispatch({ type: "SET_SHOW_PREVIEW", payload: false })
                }
                className={`rounded-md px-4 py-2 text-xs font-medium transition-colors ${
                  !showPreview
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Results
              </button>
              <button
                onClick={() =>
                  dispatch({ type: "SET_SHOW_PREVIEW", payload: true })
                }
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
        ) : !hasResults && !showError ? (
          <WelcomeScreen
            onQuickAction={onQuickAction}
            onSelectHistory={onSelectHistory}
            recentHistory={recentHistory}
          />
        ) : hasResults ? (
          showPreview && firstSucceeded?.imageUrl ? (
            <ScrollArea className="flex-1">
              <div className="p-4 sm:p-6 flex flex-col items-center justify-start min-h-full">
                <PreviewMockup
                  iconUrl={firstSucceeded.imageUrl}
                  appName={state.attachedAppData?.name}
                  genre={state.attachedAppData?.genre}
                />
              </div>
            </ScrollArea>
          ) : (
            <ScrollArea className="flex-1">
              <div className="p-4 sm:p-6 flex flex-col items-center justify-start min-h-full">
                {generating && hasSucceeded && (
                  <div className="flex items-center gap-2 rounded-full border border-border bg-card/60 px-4 py-2 mb-4">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    <span className="text-sm text-muted-foreground">
                      Refining your results...
                    </span>
                  </div>
                )}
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

      {/* Composer - always pinned at bottom */}
      <Composer onSend={onGenerate} onCancel={onCancel} hasResults={hasResults} />
    </div>
  );
}
