"use client";

import { Star } from "lucide-react";

interface AppStorePreviewProps {
  iconUrl: string;
  appName?: string;
  genre?: string;
}

export function AppStorePreview({
  iconUrl,
  appName,
  genre,
}: AppStorePreviewProps) {
  const name = appName || "My App";
  const category = genre || "Utilities";

  return (
    <div className="flex justify-center">
      <div className="w-[320px] rounded-2xl border border-border bg-card/80 p-5 space-y-5">
        {/* App header */}
        <div className="flex items-start gap-4">
          <div className="h-[80px] w-[80px] shrink-0 rounded-[18px] overflow-hidden shadow-lg ring-1 ring-border">
            <img
              src={iconUrl}
              alt={name}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0 pt-1">
            <h3 className="text-base font-semibold text-foreground truncate">
              {name}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">{category}</p>
            <div className="flex items-center gap-1 mt-2">
              <div className="flex">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`h-3 w-3 ${
                      star <= 4
                        ? "fill-yellow-500 text-yellow-500"
                        : "fill-yellow-500/50 text-yellow-500/50"
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs text-muted-foreground ml-0.5">4.8</span>
            </div>
          </div>
          <button className="mt-1 shrink-0 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground">
            GET
          </button>
        </div>

        {/* Screenshot placeholders */}
        <div className="flex gap-2 overflow-hidden">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-[140px] w-[65px] shrink-0 rounded-lg bg-muted/50 border border-border"
            />
          ))}
        </div>

        {/* Description preview */}
        <div className="space-y-1.5">
          <div className="h-2.5 rounded bg-muted/40 w-full" />
          <div className="h-2.5 rounded bg-muted/40 w-4/5" />
          <div className="h-2.5 rounded bg-muted/40 w-3/5" />
        </div>
      </div>
    </div>
  );
}
