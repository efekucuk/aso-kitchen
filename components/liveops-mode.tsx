"use client";

import { IconInput } from "@/components/icon-input";
import { Snowflake, Ghost, Heart, Sun, PartyPopper } from "lucide-react";
import { motion } from "motion/react";
import type { Theme } from "@/lib/types";

const THEMES: {
  value: Theme;
  label: string;
  icon: React.ReactNode;
  desc: string;
}[] = [
  {
    value: "holiday",
    label: "Holiday",
    icon: <Snowflake className="h-4 w-4" />,
    desc: "Christmas & Winter",
  },
  {
    value: "halloween",
    label: "Halloween",
    icon: <Ghost className="h-4 w-4" />,
    desc: "Spooky & Dark",
  },
  {
    value: "valentines",
    label: "Valentine's",
    icon: <Heart className="h-4 w-4" />,
    desc: "Love & Romance",
  },
  {
    value: "summer",
    label: "Summer",
    icon: <Sun className="h-4 w-4" />,
    desc: "Tropical & Sunny",
  },
  {
    value: "newyear",
    label: "New Year",
    icon: <PartyPopper className="h-4 w-4" />,
    desc: "Festive & Sparkling",
  },
];

interface LiveOpsFormProps {
  imageUrl: string | null;
  onImageChange: (url: string | null) => void;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
}

export function LiveOpsMode({
  imageUrl,
  onImageChange,
  theme,
  onThemeChange,
}: LiveOpsFormProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.15 }}
      className="space-y-5"
    >
      <IconInput imageUrl={imageUrl} onImageChange={onImageChange} />

      <div className="space-y-2">
        <label className="text-sm font-medium text-foreground">Season</label>
        <div className="grid grid-cols-2 gap-2">
          {THEMES.map((t) => (
            <button
              key={t.value}
              onClick={() => onThemeChange(t.value)}
              className={`flex items-center gap-2.5 rounded-lg border px-3 py-3 text-left transition-colors ${
                theme === t.value
                  ? "border-foreground/30 bg-accent"
                  : "border-border bg-background hover:bg-accent/50"
              }`}
            >
              <div
                className={
                  theme === t.value
                    ? "text-foreground"
                    : "text-muted-foreground"
                }
              >
                {t.icon}
              </div>
              <div>
                <p
                  className={`text-sm font-medium ${
                    theme === t.value
                      ? "text-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  {t.label}
                </p>
                <p className="text-xs text-muted-foreground">{t.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
