"use client";

import { useState } from "react";
import { Sparkles, Loader2 } from "lucide-react";

interface InlineRefineInputProps {
  onRefine: (instructions: string) => void;
  isRefining: boolean;
}

export function InlineRefineInput({
  onRefine,
  isRefining,
}: InlineRefineInputProps) {
  const [value, setValue] = useState("");

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed || isRefining) return;
    onRefine(trimmed);
  };

  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-border bg-card/80 backdrop-blur-sm p-1.5">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            handleSubmit();
          }
        }}
        placeholder="Refine: e.g. make it more vibrant..."
        disabled={isRefining}
        className="flex-1 min-w-0 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none px-1.5"
        autoFocus
      />
      <button
        onClick={handleSubmit}
        disabled={!value.trim() || isRefining}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none transition-colors"
      >
        {isRefining ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Sparkles className="h-3 w-3" />
        )}
      </button>
    </div>
  );
}
