"use client";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Download, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { VisuallyHidden } from "@/components/visually-hidden";
import type { Resolution } from "@/lib/types";

interface ImagePreviewDialogProps {
  imageUrl: string | null;
  resolution?: Resolution;
  onClose: () => void;
}

export function ImagePreviewDialog({
  imageUrl,
  resolution,
  onClose,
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

  return (
    <Dialog open={!!imageUrl} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-lg p-4" showCloseButton={false}>
        <VisuallyHidden>
          <DialogTitle>Icon Preview</DialogTitle>
        </VisuallyHidden>
        <DialogClose className="absolute -top-10 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm text-white hover:bg-white/25 transition-colors z-10">
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </DialogClose>
        {imageUrl && (
          <div className="space-y-3">
            <div className="relative">
              <div className="icon-squircle">
                <img
                  src={imageUrl}
                  alt="Generated icon preview"
                  className="w-full"
                />
              </div>
              {resolution && (
                <div className="absolute top-[8%] right-[8%] z-10">
                  <Badge
                    variant="secondary"
                    className="bg-black/60 backdrop-blur-sm border-0 text-xs text-white/80 px-1.5 py-0"
                  >
                    {resolution}
                  </Badge>
                </div>
              )}
            </div>
            <button
              onClick={handleDownload}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <Download className="h-4 w-4" />
              Download PNG
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
