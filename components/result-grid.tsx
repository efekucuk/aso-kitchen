"use client";

import { ResultCard } from "@/components/result-card";
import { ImagePreviewDialog } from "@/components/image-preview-dialog";
import { useState } from "react";
import { Download } from "lucide-react";
import type { GenerationResult, Resolution } from "@/lib/types";

interface ResultGridProps {
  results: GenerationResult[];
  onUpscale?: (index: number, resolution: Resolution) => void;
  onRetry?: (index: number) => void;
  onRemoveBg?: (index: number) => void;
  onExportSizes?: (index: number, packId: string) => void;
  onInlineRefine?: (index: number, instructions: string) => void;
  onDownloadAll?: () => void;
  removingBgIndex?: number | null;
  refiningIndex?: number | null;
}

export function ResultGrid({
  results,
  onUpscale,
  onRetry,
  onRemoveBg,
  onExportSizes,
  onInlineRefine,
  onDownloadAll,
  removingBgIndex,
  refiningIndex,
}: ResultGridProps) {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  if (results.length === 0) return null;

  const previewResult =
    previewIndex !== null ? results[previewIndex] : undefined;

  const succeededCount = results.filter(
    (r) => r.status === "succeeded" && r.imageUrl
  ).length;

  return (
    <>
      {succeededCount >= 2 && onDownloadAll && (
        <div className="flex justify-center mb-4">
          <button
            onClick={onDownloadAll}
            className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
          >
            <Download className="h-4 w-4" />
            Download All ({succeededCount})
          </button>
        </div>
      )}
      <div
        className={`grid gap-5 ${
          results.length === 1
            ? "grid-cols-1 max-w-[320px]"
            : results.length === 2
            ? "grid-cols-2 max-w-[640px]"
            : "grid-cols-2 sm:grid-cols-3 max-w-[960px]"
        }`}
      >
        {results.map((result, i) => (
          <ResultCard
            key={i}
            result={result}
            index={i}
            onPreview={() => setPreviewIndex(i)}
            onUpscale={onUpscale ? (res) => onUpscale(i, res) : undefined}
            onRetry={onRetry ? () => onRetry(i) : undefined}
            onRemoveBg={onRemoveBg ? () => onRemoveBg(i) : undefined}
            onExportSizes={onExportSizes ? (packId: string) => onExportSizes(i, packId) : undefined}
            onInlineRefine={onInlineRefine ? (instructions: string) => onInlineRefine(i, instructions) : undefined}
            removingBg={removingBgIndex === i}
            isRefining={refiningIndex === i}
          />
        ))}
      </div>
      <ImagePreviewDialog
        imageUrl={previewResult?.imageUrl ?? null}
        resolution={previewResult?.resolution}
        onClose={() => setPreviewIndex(null)}
        onUpscale={
          onUpscale && previewIndex !== null
            ? (res) => {
                onUpscale(previewIndex, res);
                setPreviewIndex(null);
              }
            : undefined
        }
      />
    </>
  );
}
