"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  PenLine,
  Shuffle,
  Snowflake,
  IterationCcw,
  ArrowUpCircle,
  Eraser,
  Layers,
  Palette,
  Keyboard,
  CreditCard,
  Lightbulb,
} from "lucide-react";

interface HelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const MODES = [
  {
    icon: PenLine,
    title: "Create from Scratch",
    description: "Type a description — we'll cook a brand-new icon from text alone.",
  },
  {
    icon: Shuffle,
    title: "Remix an Icon",
    description: "Attach an existing icon and describe changes to remix it.",
  },
  {
    icon: Snowflake,
    title: "Liveops / Seasonal",
    description: "Attach an icon and pick a season chip to add themed flair.",
  },
  {
    icon: IterationCcw,
    title: "Refine",
    description: "Already have results? Just type again to iterate on them.",
  },
];

const TOOLS = [
  { icon: ArrowUpCircle, label: "Upscale", description: "Crank up resolution to 2K or 4K" },
  { icon: Eraser, label: "Remove BG", description: "Strip the background — on the house" },
  { icon: Layers, label: "Batch cooking", description: "Generate up to 3 variants at once" },
  { icon: Palette, label: "Style presets", description: "Flat, 3D, Glass, Pixel and more" },
];

const SHORTCUTS = [
  { keys: ["Enter"], action: "Send / Cook" },
  { keys: ["Shift", "Enter"], action: "New line" },
];

export function HelpDialog({ open, onOpenChange }: HelpDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg gap-0 p-0">
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle className="text-lg font-semibold">
            Kitchen Guide
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Everything you need to start cooking
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[70vh] px-6 pb-6">
          <div className="space-y-6">
            {/* Recipes (Modes) */}
            <section>
              <SectionLabel>Recipes</SectionLabel>
              <div className="mt-2 space-y-1">
                {MODES.map((mode) => (
                  <div
                    key={mode.title}
                    className="flex items-start gap-3 rounded-lg border border-border/50 px-3 py-2.5"
                  >
                    <mode.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{mode.title}</p>
                      <p className="text-xs text-muted-foreground">{mode.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Kitchen Tools */}
            <section>
              <SectionLabel>Kitchen Tools</SectionLabel>
              <ul className="mt-2 space-y-1.5">
                {TOOLS.map((tool) => (
                  <li key={tool.label} className="flex items-center gap-2.5 text-sm">
                    <tool.icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="font-medium text-foreground">{tool.label}</span>
                    <span className="text-muted-foreground">— {tool.description}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Ingredients (Composer) */}
            <section>
              <SectionLabel>Ingredients</SectionLabel>
              <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                <li>Type a description to cook from text</li>
                <li>Attach an image to remix or add liveops</li>
                <li>Pick a season chip for seasonal themes</li>
                <li>Adjust settings via the gear icon</li>
              </ul>
            </section>

            {/* Keyboard Shortcuts */}
            <section>
              <SectionLabel>Shortcuts</SectionLabel>
              <div className="mt-2 space-y-1.5">
                {SHORTCUTS.map((s) => (
                  <div key={s.action} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{s.action}</span>
                    <div className="flex items-center gap-1">
                      {s.keys.map((key, i) => (
                        <span key={i}>
                          {i > 0 && <span className="mx-0.5 text-muted-foreground/50">+</span>}
                          <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-muted/50 px-1.5 text-[11px] font-mono text-muted-foreground">
                            {key}
                          </kbd>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Credits & Plans */}
            <section>
              <SectionLabel>Credits & Plans</SectionLabel>
              <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                <li>1 credit = 1 image cooked</li>
                <li>Upscale: 3 credits (2K), 10 credits (4K)</li>
                <li>Remove BG: on the house</li>
                <li>Top up anytime from the credits pill</li>
              </ul>
            </section>

            {/* Pro Tips */}
            <section>
              <SectionLabel>Pro Tips</SectionLabel>
              <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                <li>Be specific — include name, style, and colors</li>
                <li>Remix beats scratch for existing brands</li>
                <li>Refine: just type again to iterate</li>
                <li>Download all: grab every variant at once</li>
              </ul>
            </section>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
      {children}
    </h3>
  );
}
