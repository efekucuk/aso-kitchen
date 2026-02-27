"use client";

import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Download, ArrowUpCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { VisuallyHidden } from "@/components/visually-hidden";
import type { Resolution } from "@/lib/types";

interface ImagePreviewDialogProps {
  imageUrl: string | null;
  resolution?: Resolution;
  onClose: () => void;
  onUpscale?: (resolution: Resolution) => void;
}

const UPSCALE_OPTIONS: { value: Resolution; label: string }[] = [
  { value: "1K", label: "1K" },
  { value: "2K", label: "2K" },
  { value: "4K", label: "4K" },
];

export function ImagePreviewDialog({
  imageUrl,
  resolution,
  onClose,
  onUpscale,
}: ImagePreviewDialogProps) {
  const handleDownload = async () => {
    if (!imageUrl) return;
    try {
      const res = await fetch(imageUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `aso-kitchen-${Date.now()}.png`;
      a.click();
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(imageUrl, "_blank");
    }
  };

  const availableUpscales = UPSCALE_OPTIONS.filter(
    (o) => o.value !== resolution
  );

  return (
    <Dialog open={!!imageUrl} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-lg p-4">
        <VisuallyHidden>
          <DialogTitle>Icon Preview</DialogTitle>
        </VisuallyHidden>
        {imageUrl && (
          <div className="space-y-3">
            <div className="relative checkerboard rounded-xl overflow-hidden">
              <img
                src={imageUrl}
                alt="Generated icon preview"
                className="w-full"
              />
              {resolution && (
                <div className="absolute top-2 right-2">
                  <Badge
                    variant="secondary"
                    className="bg-black/60 backdrop-blur-sm border-0 text-xs text-white/80 px-1.5 py-0"
                  >
                    {resolution}
                  </Badge>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleDownload}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <Download className="h-4 w-4" />
                Download PNG
              </button>
              {onUpscale && availableUpscales.length > 0 && (
                <div className="flex gap-1">
                  {availableUpscales.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => onUpscale(opt.value)}
                      className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors"
                    >
                      <ArrowUpCircle className="h-4 w-4" />
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
