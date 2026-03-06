"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { WelcomeScreen } from "@/components/welcome-screen";
import { GeneratingOverlay } from "@/components/generating-overlay";
import { GenerationTree } from "@/components/generation-tree";
import { PreviewMockup } from "@/components/preview-mockup";
import { Composer } from "@/components/composer";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { VisuallyHidden } from "@/components/visually-hidden";
import { AlertCircle, AlertTriangle, X } from "lucide-react";
import { useWorkspace } from "@/lib/workspace-context";
import { useUsage } from "@/lib/use-usage";
import type { HistoryItem, Resolution } from "@/lib/types";

interface WorkspaceProps {
  onGenerate: () => void;
  onCancel: () => void;
  onUpscale: (nodeId: string, resultIndex: number, resolution: Resolution) => void;
  onRetry: (nodeId: string, resultIndex: number) => void;
  onExportSizes: (nodeId: string, resultIndex: number, packId: string) => void;
  onUseAsSource: (nodeId: string, resultIndex: number, thumbUrl: string) => void;
  onDownloadAll: (nodeId: string) => void;
  onQuickAction: (action: string) => void;
  onSelectHistory: (id: string) => void;
  recentHistory: HistoryItem[];
}

export function Workspace({
  onGenerate,
  onCancel,
  onUpscale,
  onRetry,
  onExportSizes,
  onUseAsSource,
  onDownloadAll,
  onQuickAction,
  onSelectHistory,
  recentHistory,
}: WorkspaceProps) {
  const [state] = useWorkspace();
  const { usage } = useUsage();
  const [dismissedErrorMsg, setDismissedErrorMsg] = useState<string | null>(null);
  const [mockupUrl, setMockupUrl] = useState<string | null>(null);

  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const prevTreeLenRef = useRef(0);

  const {
    results,
    generating,
    error,
    tree,
  } = state;

  // Auto-scroll to bottom when tree grows (new generation added)
  useEffect(() => {
    if (tree.length > prevTreeLenRef.current) {
      const id = setTimeout(() => {
        const el = scrollAreaRef.current;
        if (el) {
          el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
        }
      }, 150);
      prevTreeLenRef.current = tree.length;
      return () => clearTimeout(id);
    }
    prevTreeLenRef.current = tree.length;
  }, [tree.length]);

  const showError = error && error !== dismissedErrorMsg;
  const hasTree = tree.length > 0;
  const hasResults = hasTree || results.length > 0;

  // Track previous error to detect new ones
  const prevErrorRef = useRef<string | null>(null);
  useEffect(() => {
    prevErrorRef.current = error;
  }, [error]);

  const hasSucceeded = hasTree
    ? tree.some((n) => n.results.some((r) => r.status === "succeeded" && r.imageUrl))
    : results.some((r) => r.status === "succeeded" && r.imageUrl);

  const handlePreviewMockup = useCallback((imageUrl: string) => {
    setMockupUrl(imageUrl);
  }, []);

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0">
      {/* Generation disabled banner */}
      {usage?.generationDisabled && (
        <div className="mx-6 mt-4 flex items-center gap-3 rounded-lg border border-yellow-500/30 bg-yellow-500/5 p-3">
          <AlertTriangle className="h-4 w-4 text-yellow-500 shrink-0" />
          <p className="text-sm text-yellow-200">
            Generation is temporarily paused — we&apos;re looking into it. Your credits are safe.
          </p>
        </div>
      )}

      {/* Error banner */}
      {showError && (
        <div className="mx-6 mt-4 flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
          <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-destructive">
              Something went wrong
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
        {generating && !hasSucceeded && !hasTree ? (
          <GeneratingOverlay />
        ) : !hasResults && !showError ? (
          <WelcomeScreen
            onQuickAction={onQuickAction}
            onSelectHistory={onSelectHistory}
            recentHistory={recentHistory}
          />
        ) : hasResults ? (
          <div ref={scrollAreaRef} className="flex-1 overflow-y-auto">
            <div className="p-4 sm:p-6 flex flex-col items-center justify-start min-h-full">
              <GenerationTree
                tree={tree}
                generating={generating}
                onUpscale={onUpscale}
                onRetry={onRetry}
                onExportSizes={onExportSizes}
                onUseAsSource={onUseAsSource}
                onPreviewMockup={handlePreviewMockup}
                onDownloadAll={onDownloadAll}
              />
            </div>
          </div>
        ) : null}
      </div>

      {/* Composer - always pinned at bottom */}
      <Composer onSend={onGenerate} onCancel={onCancel} hasResults={hasResults} />

      {/* Preview Mockup dialog */}
      <Dialog open={!!mockupUrl} onOpenChange={(open) => !open && setMockupUrl(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <VisuallyHidden>
            <DialogTitle>Preview Mockup</DialogTitle>
          </VisuallyHidden>
          {mockupUrl && (
            <PreviewMockup
              iconUrl={mockupUrl}
              appName={state.attachedAppData?.name}
              genre={state.attachedAppData?.genre}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
