"use client";

import { Link, PenLine, Snowflake, ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import { useWorkspace } from "@/lib/workspace-context";
import type { HistoryItem } from "@/lib/types";

const QUICK_STARTS = [
  {
    icon: Link,
    title: "Remix from App Store",
    description: "Paste a link, fetch the icon, remix it",
    action: "appstore",
  },
  {
    icon: PenLine,
    title: "Create from scratch",
    description: "Design a brand new icon from a prompt",
    action: "create",
  },
  {
    icon: Snowflake,
    title: "Liveops",
    description: "Add seasonal or event-themed styling",
    action: "seasonal",
  },
];

const EXAMPLE_PROMPTS = [
  "A fitness tracking app called FitTrack",
  "A finance app with a shield logo",
  "A music streaming app with sound waves",
  "A food delivery app called BiteBuddy",
];

interface WelcomeScreenProps {
  onQuickAction: (action: string) => void;
  onSelectHistory: (id: string) => void;
  recentHistory: HistoryItem[];
}

export function WelcomeScreen({
  onQuickAction,
  onSelectHistory,
  recentHistory,
}: WelcomeScreenProps) {
  const [, dispatch] = useWorkspace();

  const recent = recentHistory;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex flex-col items-center justify-center flex-1 px-6 py-12"
    >
      <div className="w-full max-w-lg space-y-8">
        {/* Hero */}
        <div className="text-center space-y-3">
          <img
            src="/asokitchen-icon.png"
            alt="ASO Kitchen"
            width={48}
            height={48}
            className="mx-auto rounded-xl"
          />
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold text-foreground">
              What icon are you cooking?
            </h1>
            <p className="text-sm text-muted-foreground">
              Describe what you want, or attach an existing icon to remix
            </p>
          </div>
        </div>

        {/* Quick start cards */}
        <div className="grid gap-2">
          {QUICK_STARTS.map((qs) => (
            <button
              key={qs.action}
              onClick={() => onQuickAction(qs.action)}
              className="group flex items-center gap-3 rounded-xl border border-border bg-card/50 p-3.5 text-left transition-colors hover:bg-muted/50 hover:border-muted-foreground/30"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                <qs.icon className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {qs.title}
                </p>
                <p className="text-xs text-muted-foreground">
                  {qs.description}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
            </button>
          ))}
        </div>

        {/* Example prompts — hidden on mobile to save space */}
        <div className="hidden sm:block space-y-2.5">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider text-center">
            Try an example
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                onClick={() =>
                  dispatch({ type: "SET_INPUT_TEXT", payload: prompt })
                }
                className="rounded-full border border-border bg-card/30 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/30 hover:border-muted-foreground/30 transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* Recent history */}
        {recent.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider text-center">
              Recent
            </p>
            <div className="flex justify-center gap-2">
              {recent.map((item) => {
                const thumb =
                  item.results[0]?.thumbnailDataUrl ||
                  item.results[0]?.imageUrl;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSelectHistory(item.id)}
                    className="h-12 w-12 icon-squircle bg-muted/30 hover:ring-2 hover:ring-ring transition-shadow"
                  >
                    {thumb && (
                      <img
                        src={thumb}
                        alt={item.label}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
