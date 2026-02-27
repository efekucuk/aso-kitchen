"use client";

import { useState, useEffect, useRef } from "react";
import { Download, Expand, Loader2, RotateCcw, Eraser, Package, Pencil, Sparkles } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { UpscaleDropdown } from "@/components/upscale-dropdown";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InlineRefineInput } from "@/components/inline-refine-input";
import { EXPORT_PACKS } from "@/lib/export";
import { useIsMobile } from "@/hooks/use-mobile";
import { motion, AnimatePresence } from "motion/react";
import type { GenerationResult, Resolution } from "@/lib/types";

interface ResultCardProps {
  result: GenerationResult;
  index: number;
  onPreview: () => void;
  onUpscale?: (resolution: Resolution) => void;
  onRetry?: () => void;
  onRemoveBg?: () => void;
  onExportSizes?: (packId: string) => void;
  onInlineRefine?: (instructions: string) => void;
  removingBg?: boolean;
  isRefining?: boolean;
}

export function ResultCard({
  result,
  index,
  onPreview,
  onUpscale,
  onRetry,
  onRemoveBg,
  onExportSizes,
  onInlineRefine,
  removingBg,
  isRefining,
}: ResultCardProps) {
  const [imgLoaded, setImgLoaded] = useState(false);
  const [showRefine, setShowRefine] = useState(false);
  const isMobile = useIsMobile();
  const startTimeRef = useRef<number | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const isGenerating =
    result.status === "processing" || result.status === "starting";

  // Elapsed timer while generating — uses interval callback only (no sync setState in effect body)
  useEffect(() => {
    if (!isGenerating) {
      startTimeRef.current = null;
      return;
    }
    startTimeRef.current = Date.now();
    const interval = setInterval(() => {
      if (startTimeRef.current) {
        setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isGenerating]);

  const handleDownload = async (url: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `iconforge-${Date.now()}-${index + 1}.png`;
      a.click();
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(url, "_blank");
    }
  };

  if (result.status === "processing" || result.status === "starting") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: index * 0.1, duration: 0.3 }}
      >
        <div className="relative aspect-square overflow-hidden rounded-xl border border-border bg-muted/30">
          <Skeleton className="h-full w-full" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              <span className="text-xs text-muted-foreground font-medium">
                Generating...{elapsed > 0 ? ` (${elapsed}s)` : ""}
              </span>
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  if (result.status === "failed") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: index * 0.1, duration: 0.3 }}
      >
        <div className="relative aspect-square overflow-hidden rounded-xl border border-destructive/30 bg-destructive/5 flex flex-col items-center justify-center gap-3">
          <p className="text-sm text-destructive">Failed</p>
          {onRetry && (
            <button
              onClick={onRetry}
              className="flex items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/20 transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              Retry
            </button>
          )}
        </div>
      </motion.div>
    );
  }

  const showActions = isMobile || undefined;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1, duration: 0.3 }}
      className="group relative"
    >
      <div className="relative aspect-square overflow-hidden rounded-xl border border-border checkerboard">
        {!imgLoaded && <Skeleton className="absolute inset-0" />}
        {result.imageUrl && (
          <img
            src={result.imageUrl}
            alt={`Generated icon ${index + 1}`}
            className={`h-full w-full object-cover transition-opacity duration-300 ${
              imgLoaded ? "opacity-100" : "opacity-0"
            }`}
            onLoad={() => setImgLoaded(true)}
          />
        )}

        {removingBg && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm z-10">
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-white" />
              <span className="text-xs text-white font-medium">
                Removing background...
              </span>
            </div>
          </div>
        )}

        {result.resolution && imgLoaded && (
          <div
            className={`absolute top-2 right-2 transition-opacity ${
              showActions ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            }`}
          >
            <Badge
              variant="secondary"
              className="bg-black/60 backdrop-blur-sm border-0 text-xs text-white/80 px-1.5 py-0"
            >
              {result.resolution}
            </Badge>
          </div>
        )}

        <div
          className={`absolute inset-0 flex flex-col items-center justify-end gap-1.5 bg-gradient-to-t from-black/70 via-black/20 to-transparent transition-opacity duration-200 p-3 ${
            showActions ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          }`}
        >
          {/* Row 1: Edit actions */}
          <div className="flex items-center justify-center gap-1.5">
            <button
              onClick={() => result.imageUrl && onPreview()}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm text-white hover:bg-white/25 transition-colors"
            >
              <Expand className="h-4 w-4" />
            </button>
            {onInlineRefine && (
              <button
                onClick={() => setShowRefine((v) => !v)}
                className={`flex h-9 w-9 items-center justify-center rounded-lg backdrop-blur-sm text-white transition-colors ${
                  showRefine ? "bg-white/30" : "bg-white/15 hover:bg-white/25"
                }`}
                title="Refine this result"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {onRemoveBg && !removingBg && (
              <button
                onClick={onRemoveBg}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm text-white hover:bg-white/25 transition-colors"
                title="Remove background"
              >
                <Eraser className="h-4 w-4" />
              </button>
            )}
          </div>
          {/* Row 2: Export actions */}
          <div className="flex items-center justify-center gap-1.5">
            <button
              onClick={() => result.imageUrl && handleDownload(result.imageUrl)}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-white/15 backdrop-blur-sm px-2.5 text-white hover:bg-white/25 transition-colors"
            >
              <Download className="h-4 w-4" />
              <span className="text-sm font-medium">PNG</span>
            </button>
            {onExportSizes && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm text-white hover:bg-white/25 transition-colors"
                    title="Export icon pack"
                  >
                    <Package className="h-4 w-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  {EXPORT_PACKS.map((pack) => (
                    <DropdownMenuItem
                      key={pack.id}
                      onClick={() => onExportSizes(pack.id)}
                    >
                      <span className="flex-1">{pack.label}</span>
                      <span className="text-xs text-muted-foreground">
                        {pack.sizes.length} sizes
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {onUpscale && (
              <UpscaleDropdown
                onUpscale={onUpscale}
                currentResolution={result.resolution}
              />
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showRefine && onInlineRefine && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="pt-2">
              <InlineRefineInput
                onRefine={(instructions) => {
                  onInlineRefine(instructions);
                  setShowRefine(false);
                }}
                isRefining={isRefining ?? false}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
