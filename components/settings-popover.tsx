"use client";

import type { ReactNode } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { BatchSelector } from "@/components/batch-selector";
import { BrandColors } from "@/components/brand-colors";
import { ReferenceImages } from "@/components/reference-images";
import { useWorkspace } from "@/lib/workspace-context";

const STYLE_PRESETS = [
  { id: "flat", label: "Flat", description: "Clean & modern" },
  { id: "3d", label: "3D", description: "Rich & dimensional" },
  { id: "glassmorphism", label: "Glass", description: "Frosted & translucent" },
  { id: "pixel-art", label: "Pixel", description: "Retro & nostalgic" },
];

const PRESET_IDS = new Set(STYLE_PRESETS.map((p) => p.id));

interface SettingsPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

function SettingsContent() {
  const [state, dispatch] = useWorkspace();

  return (
    <div className="divide-y divide-border">
      {/* Variations */}
      <div className="p-4">
        <BatchSelector
          value={state.batchSize}
          onChange={(size) =>
            dispatch({ type: "SET_BATCH_SIZE", payload: size })
          }
        />
      </div>

      {/* Style Preset */}
      <div className="p-4 space-y-2">
        <label className="text-sm font-medium text-foreground">
          Style
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {STYLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() =>
                dispatch({
                  type: "SET_STYLE_PRESET",
                  payload:
                    state.stylePreset === preset.id ? "" : preset.id,
                })
              }
              className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                state.stylePreset === preset.id
                  ? "border-foreground/30 bg-accent"
                  : "border-border bg-background hover:bg-accent/50"
              }`}
            >
              <p
                className={`text-xs font-medium ${
                  state.stylePreset === preset.id
                    ? "text-foreground"
                    : "text-muted-foreground"
                }`}
              >
                {preset.label}
              </p>
              <p className="text-[10px] text-muted-foreground">
                {preset.description}
              </p>
            </button>
          ))}
        </div>
        <input
          type="text"
          placeholder="Or describe your own style..."
          value={PRESET_IDS.has(state.stylePreset) ? "" : state.stylePreset}
          onChange={(e) =>
            dispatch({ type: "SET_STYLE_PRESET", payload: e.target.value })
          }
          onFocus={() => {
            if (PRESET_IDS.has(state.stylePreset)) {
              dispatch({ type: "SET_STYLE_PRESET", payload: "" });
            }
          }}
          maxLength={200}
          className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        />
      </div>

      {/* Brand Colors */}
      <div className="p-4">
        <BrandColors
          colors={state.brandColors}
          onChange={(colors) =>
            dispatch({ type: "SET_BRAND_COLORS", payload: colors })
          }
        />
      </div>

      {/* Reference Images */}
      <div className="p-4">
        <ReferenceImages
          images={state.referenceImages}
          onChange={(images) =>
            dispatch({ type: "SET_REFERENCE_IMAGES", payload: images })
          }
        />
      </div>
    </div>
  );
}

export function SettingsPopover({
  open,
  onOpenChange,
  children,
}: SettingsPopoverProps) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{children}</SheetTrigger>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Settings</SheetTitle>
          </SheetHeader>
          <SettingsContent />
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        className="w-80 p-0"
        sideOffset={8}
      >
        <SettingsContent />
      </PopoverContent>
    </Popover>
  );
}
