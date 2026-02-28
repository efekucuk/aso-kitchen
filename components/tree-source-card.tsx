"use client";

import { Badge } from "@/components/ui/badge";
import { Pencil } from "lucide-react";
import { motion } from "motion/react";
import { useIsMobile } from "@/hooks/use-mobile";

interface TreeSourceCardProps {
  imageUrl: string;
  generating?: boolean;
  onRefine?: () => void;
}

export function TreeSourceCard({ imageUrl, generating, onRefine }: TreeSourceCardProps) {
  const isMobile = useIsMobile();

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="flex flex-col items-center gap-1.5"
    >
      <Badge variant="secondary" className="text-[11px] font-medium">
        Original
      </Badge>
      <div className="group relative w-[200px] sm:w-[280px]">
        <div className="aspect-square overflow-hidden rounded-xl border border-border checkerboard">
          <img
            src={imageUrl}
            alt="Source icon"
            className="h-full w-full object-cover"
          />
        </div>
        {onRefine && (
          <div
            className={`absolute top-2 right-2 transition-opacity ${
              isMobile ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            }${generating ? " opacity-50 pointer-events-none" : ""}`}
          >
            <button
              onClick={() => { if (!generating) onRefine(); }}
              className="flex h-7 w-7 items-center justify-center rounded-md bg-black/60 text-white backdrop-blur-sm hover:bg-black/80 transition-colors"
              title="Use original as source"
              aria-label="Use original as source"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
