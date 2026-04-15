"use client";

import { IPhoneFrame } from "@/components/iphone-frame";

interface HomeScreenPreviewProps {
  iconUrl: string;
  appName?: string;
}

const PLACEHOLDER_GRADIENTS = [
  "from-pink-500 to-rose-500",
  "from-blue-500 to-cyan-500",
  "from-green-500 to-emerald-500",
  "from-purple-500 to-violet-500",
  "from-orange-500 to-amber-500",
  "from-teal-500 to-cyan-500",
  "from-indigo-500 to-blue-500",
  "from-red-500 to-pink-500",
  "from-yellow-500 to-orange-500",
  "from-violet-500 to-purple-500",
  "from-emerald-500 to-green-500",
  "from-cyan-500 to-teal-500",
  "from-rose-500 to-red-500",
  "from-amber-500 to-yellow-500",
  "from-blue-600 to-indigo-500",
  "from-green-600 to-teal-500",
  "from-pink-600 to-purple-500",
  "from-orange-600 to-red-500",
  "from-violet-600 to-indigo-500",
  "from-teal-600 to-emerald-500",
  "from-cyan-600 to-blue-500",
  "from-red-600 to-rose-500",
  "from-indigo-600 to-violet-500",
  "from-yellow-600 to-amber-500",
];

const PLACEHOLDER_LABELS = [
  "Photos", "Mail", "Maps", "Notes", "Music", "Health",
  "Files", "News", "Books", "Stocks", "Clock", "Weather",
  "Safari", "Camera", "Wallet", "Fitness", "Podcast", "Tips",
  "TV", "Reminders", "Calc", "Compass", "Translate", "Freeform",
];

const ICON_SLOT = 7; // prominent middle-area slot

export function HomeScreenPreview({ iconUrl, appName }: HomeScreenPreviewProps) {
  const gridIcons = Array.from({ length: 24 }, (_, i) => i);
  const dockIcons = [20, 21, 22, 23];

  return (
    <IPhoneFrame>
      {/* Icon grid */}
      <div className="grid grid-cols-4 gap-x-4 gap-y-3 px-4">
        {gridIcons.map((i) => {
          const isAppIcon = i === ICON_SLOT;
          const label = isAppIcon
            ? (appName || "App").slice(0, 8)
            : PLACEHOLDER_LABELS[i] || "App";

          return (
            <div key={i} className="flex flex-col items-center gap-1">
              {isAppIcon ? (
                <div className="relative">
                  <div className="h-[50px] w-[50px] rounded-[12px] overflow-hidden shadow-lg ring-1 ring-white/10">
                    <img
                      src={iconUrl}
                      alt={label}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="absolute -inset-1 rounded-[16px] bg-primary/20 blur-lg -z-10" />
                </div>
              ) : (
                <div
                  className={`h-[50px] w-[50px] rounded-[12px] bg-gradient-to-br ${PLACEHOLDER_GRADIENTS[i % PLACEHOLDER_GRADIENTS.length]} opacity-40`}
                />
              )}
              <span className="text-[9px] text-white/60 truncate w-full text-center">
                {label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Dock */}
      <div className="mt-3 mx-3 rounded-2xl bg-white/10 backdrop-blur-sm p-2 flex justify-around">
        {dockIcons.map((i) => (
          <div
            key={`dock-${i}`}
            className={`h-[46px] w-[46px] rounded-[11px] bg-gradient-to-br ${PLACEHOLDER_GRADIENTS[(i + 5) % PLACEHOLDER_GRADIENTS.length]} opacity-50`}
          />
        ))}
      </div>
    </IPhoneFrame>
  );
}
