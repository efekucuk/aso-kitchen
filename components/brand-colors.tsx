"use client";

import { useRef } from "react";
import { Plus, X } from "lucide-react";

interface BrandColorsProps {
  colors: string[];
  onChange: (colors: string[]) => void;
}

const DEFAULT_COLORS = ["#FF5722", "#1A1A2E", "#6366F1"];

export function BrandColors({ colors, onChange }: BrandColorsProps) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const addColor = () => {
    if (colors.length >= 3) return;
    const next =
      DEFAULT_COLORS.find((c) => !colors.includes(c)) || "#000000";
    onChange([...colors, next]);
  };

  const removeColor = (index: number) => {
    onChange(colors.filter((_, i) => i !== index));
  };

  const updateColor = (index: number, value: string) => {
    const updated = [...colors];
    updated[index] = value;
    onChange(updated);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-foreground">
          Brand Colors
          <span className="text-muted-foreground font-normal ml-1.5">
            (optional)
          </span>
        </label>
        {colors.length < 3 && (
          <button
            type="button"
            onClick={addColor}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        )}
      </div>

      {colors.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {colors.map((color, i) => (
            <div
              key={i}
              className="flex items-center gap-1 rounded-md border border-border bg-background px-1.5 py-1"
            >
              <button
                type="button"
                onClick={() => inputRefs.current[i]?.click()}
                className="h-5 w-5 rounded-full border border-border/50 shadow-sm cursor-pointer hover:scale-110 transition-transform shrink-0"
                style={{ backgroundColor: color }}
              />
              <input
                ref={(el) => { inputRefs.current[i] = el; }}
                type="color"
                value={color}
                onChange={(e) => updateColor(i, e.target.value)}
                className="sr-only"
              />
              <input
                type="text"
                value={color.toUpperCase()}
                onChange={(e) => {
                  const v = e.target.value;
                  if (/^#[0-9A-Fa-f]{0,6}$/.test(v)) {
                    updateColor(i, v);
                  }
                }}
                className="w-[60px] bg-transparent text-[11px] font-mono text-muted-foreground focus:text-foreground focus:outline-none"
                maxLength={7}
              />
              <button
                type="button"
                onClick={() => removeColor(i)}
                className="h-4 w-4 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors shrink-0"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
