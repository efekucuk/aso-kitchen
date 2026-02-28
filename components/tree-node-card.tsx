"use client";

import { ResultCard } from "@/components/result-card";
import { ImagePreviewDialog } from "@/components/image-preview-dialog";
import { Badge } from "@/components/ui/badge";
import { Download, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { useState, useCallback } from "react";
import { getParentResultThumb } from "@/lib/tree-utils";
import type { TreeNode, Resolution } from "@/lib/types";

interface TreeNodeCardProps {
  node: TreeNode;
  tree: TreeNode[];
  generating?: boolean;
  onUpscale?: (nodeId: string, resultIndex: number, resolution: Resolution) => void;
  onRetry?: (nodeId: string, resultIndex: number) => void;
  onRemoveBg?: (nodeId: string, resultIndex: number) => void;
  onExportSizes?: (nodeId: string, resultIndex: number, packId: string) => void;
  onUseAsSource?: (nodeId: string, resultIndex: number, thumbUrl: string) => void;
  onPreviewMockup?: (imageUrl: string) => void;
  onDownloadAll?: (nodeId: string) => void;
  removingBgNodeId?: string | null;
  removingBgIndex?: number | null;
}

const MODE_LABELS: Record<string, string> = {
  create: "Create",
  remix: "Remix",
  liveops: "LiveOps",
  upscale: "Upscale",
};

export function TreeNodeCard({
  node,
  tree,
  generating,
  onUpscale,
  onRetry,
  onRemoveBg,
  onExportSizes,
  onUseAsSource,
  onPreviewMockup,
  onDownloadAll,
  removingBgNodeId,
  removingBgIndex,
}: TreeNodeCardProps) {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [promptExpanded, setPromptExpanded] = useState(false);
  const togglePrompt = useCallback(() => setPromptExpanded((p) => !p), []);
  const parentThumb = getParentResultThumb(tree, node);
  const isUpscale = node.input.prompt?.startsWith("Upscale to ");
  const displayMode = isUpscale ? "upscale" : node.input.mode;
  const promptIsLong = (node.input.prompt?.length ?? 0) > 60;
  const previewResult =
    previewIndex !== null ? node.results[previewIndex] : undefined;

  const succeededCount = node.results.filter(
    (r) => r.status === "succeeded" && r.imageUrl
  ).length;

  const isSingle = node.results.length <= 1;

  // Header badges — shared between both layouts
  const headerBadges = (
    <>
      <Badge variant="secondary" className="text-[11px] font-medium">
        {MODE_LABELS[displayMode] || displayMode}
      </Badge>
      {parentThumb && (
        <div className="flex items-center gap-1.5 rounded-full bg-muted/50 px-2 py-0.5">
          <img
            src={parentThumb}
            alt="Parent"
            className="h-4 w-4 icon-squircle object-cover"
          />
          <span className="text-[10px] text-muted-foreground">source</span>
        </div>
      )}
      {node.input.theme && (
        <Badge variant="outline" className="text-[10px]">
          {node.input.theme}
        </Badge>
      )}
    </>
  );

  const resultCards = node.results.map((result, i) => (
    <ResultCard
      key={`${node.id}-${i}`}
      result={result}
      index={i}
      prompt={node.input.prompt}
      generationStartedAt={node.createdAt}
      generating={generating}
      onPreview={() => setPreviewIndex(i)}
      onUpscale={
        onUpscale ? (res) => onUpscale(node.id, i, res) : undefined
      }
      onRetry={onRetry ? () => onRetry(node.id, i) : undefined}
      onRemoveBg={onRemoveBg ? () => onRemoveBg(node.id, i) : undefined}
      onExportSizes={
        onExportSizes
          ? (packId: string) => onExportSizes(node.id, i, packId)
          : undefined
      }
      onUseAsSource={
        onUseAsSource && result.imageUrl
          ? () => onUseAsSource(node.id, i, result.imageUrl!)
          : undefined
      }
      onPreviewMockup={
        onPreviewMockup && result.imageUrl
          ? () => onPreviewMockup(result.imageUrl!)
          : undefined
      }
      removingBg={
        removingBgNodeId === node.id && removingBgIndex === i
      }
    />
  ));

  // ─── Single result: cardless compact layout ───
  if (isSingle) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="flex flex-col items-center gap-1.5 w-full"
      >
        {/* Badges row */}
        <div className="flex items-center justify-center gap-2 flex-wrap">
          {headerBadges}
        </div>

        {/* Prompt */}
        {node.input.prompt && (
          <p
            onClick={promptIsLong ? togglePrompt : undefined}
            className={`text-xs text-center text-muted-foreground max-w-[280px] sm:max-w-[360px] ${
              promptExpanded ? "" : "line-clamp-2"
            } ${promptIsLong ? "cursor-pointer hover:text-foreground transition-colors" : ""}`}
          >
            {node.input.prompt}
          </p>
        )}

        {/* Generating state */}
        {node.generating && node.results.length === 0 && (
          <div className="w-[200px] sm:w-[280px] aspect-square rounded-xl border border-border bg-muted/20 flex items-center justify-center">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="text-sm text-muted-foreground">Generating...</span>
            </div>
          </div>
        )}

        {/* Error state */}
        {node.error && (
          <div className="w-[200px] sm:w-[280px] rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <p className="text-sm text-destructive">{node.error}</p>
          </div>
        )}

        {/* Single result */}
        {node.results.length > 0 && (
          <div className="w-[200px] sm:w-[280px]">
            {resultCards[0]}
          </div>
        )}

        <ImagePreviewDialog
          imageUrl={previewResult?.imageUrl ?? null}
          resolution={previewResult?.resolution}
          onClose={() => setPreviewIndex(null)}
        />
      </motion.div>
    );
  }

  // ─── Multi result: tight bordered card ───
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="w-full max-w-[440px] sm:max-w-[640px]"
    >
      <div className="rounded-xl border border-border/50 bg-card/30 p-3 sm:p-4">
        {/* Header */}
        <div className="flex items-center gap-1.5 flex-wrap mb-2">
          {headerBadges}
          {node.input.prompt && (
            <span
              onClick={promptIsLong ? togglePrompt : undefined}
              className={`text-xs text-muted-foreground flex-1 min-w-0 ${
                promptExpanded ? "whitespace-normal" : "truncate"
              } ${promptIsLong ? "cursor-pointer hover:text-foreground transition-colors" : ""}`}
            >
              {node.input.prompt}
            </span>
          )}
          {/* Download all — right-aligned text link */}
          {succeededCount >= 2 && onDownloadAll && (
            <button
              onClick={() => onDownloadAll(node.id)}
              className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
            >
              <Download className="h-3 w-3" />
              All ({succeededCount})
            </button>
          )}
        </div>

        {/* Generating state */}
        {node.generating && node.results.length === 0 && (
          <div className="flex items-center justify-center py-8">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="text-sm text-muted-foreground">Generating...</span>
            </div>
          </div>
        )}

        {/* Error state */}
        {node.error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 mb-2">
            <p className="text-sm text-destructive">{node.error}</p>
          </div>
        )}

        {/* Results grid */}
        {node.results.length > 0 && (
          <div
            className={`grid gap-2 sm:gap-3 ${
              node.results.length === 2
                ? "grid-cols-2"
                : "grid-cols-3"
            }`}
          >
            {resultCards}
          </div>
        )}
      </div>

      <ImagePreviewDialog
        imageUrl={previewResult?.imageUrl ?? null}
        resolution={previewResult?.resolution}
        onClose={() => setPreviewIndex(null)}
      />
    </motion.div>
  );
}
