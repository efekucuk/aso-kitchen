"use client";

import { Blend, Palette, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import type { Mode } from "@/lib/types";

const TABS: { value: Mode; label: string; icon: React.ReactNode }[] = [
  { value: "remix", label: "Remix", icon: <Blend className="h-4 w-4" /> },
  { value: "liveops", label: "LiveOps", icon: <Palette className="h-4 w-4" /> },
  { value: "create", label: "Create", icon: <Sparkles className="h-4 w-4" /> },
];

interface WorkspaceToolbarProps {
  mode: Mode;
  onModeChange: (mode: Mode) => void;
}

export function WorkspaceToolbar({ mode, onModeChange }: WorkspaceToolbarProps) {
  return (
    <div className="flex items-center gap-3 border-b border-border px-4 h-13 shrink-0">
      <SidebarTrigger className="text-muted-foreground hover:text-foreground" />

      <div className="relative flex gap-0.5 rounded-lg bg-muted p-0.5">
        {TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => onModeChange(tab.value)}
            className={`relative z-10 flex items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
              mode === tab.value
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {mode === tab.value && (
              <motion.div
                layoutId="activeTab"
                className="absolute inset-0 rounded-md bg-background shadow-sm border border-border"
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-1.5">
              {tab.icon}
              {tab.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
