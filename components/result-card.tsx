"use client";

import { useState, useEffect } from "react";
import {
  Download,
  Loader2,
  RotateCcw,
  Eraser,
  Package,
  ArrowUpCircle,
  MoreHorizontal,
  Pencil,
  ClipboardCopy,
  Smartphone,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EXPORT_PACKS, copyImageToClipboard } from "@/lib/export";

import { motion } from "motion/react";
import { toast } from "sonner";
import type { GenerationResult, Resolution } from "@/lib/types";

const UPSCALE_OPTIONS: { value: Resolution; label: string; size: string; credits: number }[] = [
  { value: "1K", label: "1K", size: "1024px", credits: 1 },
  { value: "2K", label: "2K", size: "2048px", credits: 3 },
  { value: "4K", label: "4K", size: "4096px", credits: 10 },
];

interface ResultCardProps {
  result: GenerationResult;
  index: number;
  prompt?: string;
  generationStartedAt?: number;
  generating?: boolean;
  onPreview: () => void;
  onUpscale?: (resolution: Resolution) => void;
  onRetry?: () => void;
  onRemoveBg?: () => void;
  onExportSizes?: (packId: string) => void;
  onUseAsSource?: () => void;
  onPreviewMockup?: () => void;
  removingBg?: boolean;
}

// Timer ticks at ~1.4x real speed so displayed seconds lag behind wall-clock,
// making generation feel faster when it completes.
const TIMER_TICK_MS = 1400;

export function ResultCard({
  result,
  index,
  prompt,
  generationStartedAt,
  generating,
  onPreview,
  onUpscale,
  onRetry,
  onRemoveBg,
  onExportSizes,
  onUseAsSource,
  onPreviewMockup,
  removingBg,
}: ResultCardProps) {
  const [imgLoaded, setImgLoaded] = useState(false);

  const [elapsed, setElapsed] = useState(0);

  const isGenerating =
    result.status === "processing" || result.status === "starting";

  // Anchor timer to the node's createdAt so switching branch tabs doesn't reset it.
  // Each displayed "second" is actually TIMER_TICK_MS real milliseconds.
  useEffect(() => {
    if (!isGenerating) return;
    const anchor = generationStartedAt ?? Date.now();
    // Show correct elapsed immediately on mount (e.g. after tab switch back)
    const initial = Math.floor((Date.now() - anchor) / TIMER_TICK_MS);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync timer to real start time on mount
    setElapsed(initial);
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - anchor) / TIMER_TICK_MS));
    }, 1000);
    return () => clearInterval(interval);
  }, [isGenerating, generationStartedAt]);

  const handleDownload = async (url: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `aso-kitchen-${Date.now()}-${index + 1}.png`;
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
          <p className="text-sm text-destructive">Oops, this one failed</p>
          {onRetry && (
            <button
              onClick={() => { if (!generating) onRetry(); }}
              className={`flex items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/20 transition-colors${generating ? " opacity-50 pointer-events-none" : ""}`}
            >
              <RotateCcw className="h-3 w-3" />
              Retry
            </button>
          )}
        </div>
      </motion.div>
    );
  }

  const RES_ORDER: Record<string, number> = { "1K": 1, "2K": 2, "4K": 3 };
  const availableUpscales = UPSCALE_OPTIONS.filter(
    (o) => RES_ORDER[o.value] > RES_ORDER[result.resolution || "1K"]
  );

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
            className={`h-full w-full object-cover cursor-pointer transition-opacity duration-300 ${
              imgLoaded ? "opacity-100" : "opacity-0"
            }`}
            onClick={onPreview}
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
            className="absolute top-2 left-2 transition-opacity sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Badge
              variant="secondary"
              className="bg-black/60 backdrop-blur-sm border-0 text-xs text-white/80 px-1.5 py-0"
            >
              {result.resolution}
            </Badge>
          </div>
        )}

        {imgLoaded && (
          <div
            className="absolute top-2 right-2 transition-opacity sm:opacity-0 sm:group-hover:opacity-100"
          >
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  aria-label="Result options"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/50 backdrop-blur-sm text-white hover:bg-black/70 transition-colors"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {onUseAsSource && (
                  <DropdownMenuItem
                    onClick={() => { if (!generating) onUseAsSource(); }}
                    className={generating ? "opacity-50 pointer-events-none" : ""}
                  >
                    <Pencil className="h-4 w-4 mr-2" />
                    Refine
                  </DropdownMenuItem>
                )}

                {onPreviewMockup && (
                  <DropdownMenuItem onClick={onPreviewMockup}>
                    <Smartphone className="h-4 w-4 mr-2" />
                    Preview Mockup
                  </DropdownMenuItem>
                )}

                {onUpscale && availableUpscales.length > 0 && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger
                      className={generating ? "opacity-50 pointer-events-none" : ""}
                    >
                      <ArrowUpCircle className="h-4 w-4 mr-2" />
                      Upscale
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      {availableUpscales.map((opt) => (
                        <DropdownMenuItem
                          key={opt.value}
                          onClick={() => { if (!generating) onUpscale(opt.value); }}
                        >
                          <span>
                            {opt.label}{" "}
                            <span className="text-muted-foreground">
                              ({opt.size})
                            </span>
                          </span>
                          <span className="text-muted-foreground ml-auto text-xs">
                            {opt.credits} {opt.credits === 1 ? "credit" : "credits"}
                          </span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}

                {onRemoveBg && !removingBg && (
                  <DropdownMenuItem
                    onClick={() => { if (!generating) onRemoveBg(); }}
                    className={generating ? "opacity-50 pointer-events-none" : ""}
                  >
                    <Eraser className="h-4 w-4 mr-2" />
                    Remove background
                  </DropdownMenuItem>
                )}

                <DropdownMenuSeparator />

                {result.imageUrl && (
                  <DropdownMenuItem
                    onClick={() => handleDownload(result.imageUrl!)}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Download PNG
                  </DropdownMenuItem>
                )}

                {result.imageUrl && (
                  <DropdownMenuItem
                    onClick={async () => {
                      try {
                        await copyImageToClipboard(result.imageUrl!);
                        toast.success("Image copied");
                      } catch {
                        toast.error("Failed to copy image");
                      }
                    }}
                  >
                    <ClipboardCopy className="h-4 w-4 mr-2" />
                    Copy image
                  </DropdownMenuItem>
                )}

                {onExportSizes && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <Package className="h-4 w-4 mr-2" />
                      Export sizes
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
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
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}

                {prompt && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => {
                        navigator.clipboard.writeText(prompt);
                        toast.success("Prompt copied");
                      }}
                    >
                      <ClipboardCopy className="h-4 w-4 mr-2" />
                      Copy prompt
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
    </motion.div>
  );
}
