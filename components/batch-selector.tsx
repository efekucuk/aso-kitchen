"use client";

import type { BatchSize } from "@/lib/types";

interface BatchSelectorProps {
  value: BatchSize;
  onChange: (size: BatchSize) => void;
}

export function BatchSelector({ value, onChange }: BatchSelectorProps) {
  const sizes: BatchSize[] = [1, 2, 3];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-foreground">
          Variations
        </label>
        <span className="text-[10px] text-muted-foreground">
          {value} {value === 1 ? "credit" : "credits"}
        </span>
      </div>
      <div className="flex gap-1 rounded-lg bg-muted p-1">
        {sizes.map((size) => (
          <button
            key={size}
            onClick={() => onChange(size)}
            className={`flex-1 rounded-md py-1.5 text-sm font-medium transition-colors ${
              value === size
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {size}
          </button>
        ))}
      </div>
    </div>
  );
}
