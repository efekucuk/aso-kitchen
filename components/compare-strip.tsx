"use client";

import { X } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface CompareSource {
  imageUrl: string;
  label: string;
}

interface CompareStripProps {
  source: CompareSource | null;
  onDismiss: () => void;
}

export function CompareStrip({ source, onDismiss }: CompareStripProps) {
  return (
    <AnimatePresence>
      {source && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2 }}
          className="overflow-hidden"
        >
          <div className="flex items-center gap-3 px-6 py-3 border-b border-border bg-card/30">
            <div className="h-16 w-16 shrink-0 rounded-lg border border-border overflow-hidden checkerboard">
              <img
                src={source.imageUrl}
                alt={source.label}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">
                {source.label}
              </p>
              <p className="text-xs text-muted-foreground">
                Compare with generated results
              </p>
            </div>
            <button
              onClick={onDismiss}
              className="shrink-0 h-6 w-6 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
