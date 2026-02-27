"use client";

import { Wand2, Sparkles, PenLine, ArrowRight } from "lucide-react";
import type { Mode } from "@/lib/types";

interface EmptyCanvasProps {
  onQuickStart?: (preset: {
    mode: Mode;
    appName?: string;
    appDescription?: string;
    genre?: string;
  }) => void;
}

const modes = [
  {
    icon: Wand2,
    label: "Remix",
    description: "Transform an existing icon with AI-powered edits",
  },
  {
    icon: Sparkles,
    label: "LiveOps",
    description: "Add seasonal themes like Holiday or Halloween",
  },
  {
    icon: PenLine,
    label: "Create",
    description: "Design a brand new icon from a description",
  },
];

const quickStarts = [
  {
    label: "Create a fitness app icon",
    preset: {
      mode: "create" as Mode,
      appName: "FitTrack",
      appDescription:
        "A fitness tracking app that helps users log workouts, track progress, and stay motivated with daily goals",
      genre: "Health & Fitness",
    },
  },
  {
    label: "Create a music streaming icon",
    preset: {
      mode: "create" as Mode,
      appName: "Wavelength",
      appDescription:
        "A music streaming and discovery app where users find new artists, create playlists, and share music with friends",
      genre: "Music",
    },
  },
  {
    label: "Create a finance app icon",
    preset: {
      mode: "create" as Mode,
      appName: "Vault",
      appDescription:
        "A personal finance app that tracks spending, manages budgets, and provides smart savings insights",
      genre: "Finance",
    },
  },
];

export function EmptyCanvas({ onQuickStart }: EmptyCanvasProps) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-6 py-12">
      <div className="max-w-md space-y-8">
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">
            Create stunning app icons with AI
          </h2>
          <p className="text-sm text-muted-foreground">
            Choose a mode from the toolbar, configure your settings, and
            generate
          </p>
        </div>

        <div className="grid gap-3">
          {modes.map((m) => (
            <div
              key={m.label}
              className="flex items-center gap-3 rounded-lg border border-border bg-card/50 p-3 text-left"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted">
                <m.icon className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{m.label}</p>
                <p className="text-xs text-muted-foreground">
                  {m.description}
                </p>
              </div>
            </div>
          ))}
        </div>

        {onQuickStart && (
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Quick start
            </p>
            <div className="flex flex-col gap-2">
              {quickStarts.map((qs) => (
                <button
                  key={qs.label}
                  onClick={() => onQuickStart(qs.preset)}
                  className="flex items-center justify-between rounded-lg border border-border bg-card/30 px-3 py-2.5 text-left text-sm text-muted-foreground hover:text-foreground hover:bg-muted/30 hover:border-muted-foreground/30 transition-colors group"
                >
                  <span>{qs.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
