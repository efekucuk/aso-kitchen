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
      <div className="w-full max-w-[380px] rounded-2xl border border-white/10 bg-zinc-950 overflow-hidden">
        {/* App header */}
        <div className="flex items-start gap-4 p-5 pb-4">
          <div className="h-[72px] w-[72px] shrink-0 rounded-[16px] overflow-hidden shadow-lg ring-1 ring-white/10">
            <img
              src={iconUrl}
              alt={name}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0 pt-0.5">
            <h3 className="text-[15px] font-semibold text-white truncate">
              {name}
            </h3>
            <p className="text-xs text-white/40 mt-0.5">{category}</p>
            <div className="flex items-center gap-1.5 mt-2">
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
              <span className="text-xs text-white/40">4.8</span>
            </div>
          </div>
          <button className="mt-2 shrink-0 rounded-full bg-blue-500 px-5 py-1.5 text-xs font-bold text-white">
            GET
          </button>
        </div>

        {/* Info bar */}
        <div className="flex justify-between border-y border-white/8 mx-5 py-3">
          <div className="text-center flex-1">
            <p className="text-[10px] text-white/30 uppercase tracking-wider">Age</p>
            <p className="text-sm text-white/70 font-medium mt-0.5">4+</p>
          </div>
          <div className="w-px bg-white/8" />
          <div className="text-center flex-1">
            <p className="text-[10px] text-white/30 uppercase tracking-wider">Size</p>
            <p className="text-sm text-white/70 font-medium mt-0.5">48 MB</p>
          </div>
          <div className="w-px bg-white/8" />
          <div className="text-center flex-1">
            <p className="text-[10px] text-white/30 uppercase tracking-wider">Category</p>
            <p className="text-sm text-white/70 font-medium mt-0.5 truncate px-1">{category}</p>
          </div>
          <div className="w-px bg-white/8" />
          <div className="text-center flex-1">
            <p className="text-[10px] text-white/30 uppercase tracking-wider">Lang</p>
            <p className="text-sm text-white/70 font-medium mt-0.5">EN</p>
          </div>
        </div>

        {/* Screenshot placeholders */}
        <div className="px-5 pt-4 pb-3">
          <h4 className="text-xs font-semibold text-white/60 mb-3">Preview</h4>
          <div className="flex gap-2.5 overflow-hidden">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-[200px] w-[95px] shrink-0 rounded-xl bg-white/5 border border-white/8"
              />
            ))}
          </div>
        </div>

        {/* Description skeleton */}
        <div className="px-5 pb-5 pt-2 space-y-2">
          <div className="h-2.5 rounded-full bg-white/6 w-full" />
          <div className="h-2.5 rounded-full bg-white/6 w-[85%]" />
          <div className="h-2.5 rounded-full bg-white/6 w-[65%]" />
        </div>
      </div>
    </div>
  );
}
