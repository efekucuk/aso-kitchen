"use client";

import type { ReactNode } from "react";

interface IPhoneFrameProps {
  children: ReactNode;
}

/**
 * Pure Tailwind CSS iPhone 15 Pro frame with Dynamic Island.
 * Content is rendered inside the "screen" area.
 * Based on Flowbite device mockups (MIT licensed).
 */
export function IPhoneFrame({ children }: IPhoneFrameProps) {
  return (
    <div className="relative mx-auto" style={{ width: 290 }}>
      {/* Outer titanium body */}
      <div className="relative rounded-[3rem] border-[3px] border-zinc-500/80 bg-zinc-800 shadow-[0_0_40px_rgba(0,0,0,0.5)]">
        {/* Left side buttons */}
        <div className="absolute -left-[4px] top-[72px] w-[4px] h-[28px] rounded-l-md bg-zinc-600" />
        <div className="absolute -left-[4px] top-[112px] w-[4px] h-[48px] rounded-l-md bg-zinc-600" />
        <div className="absolute -left-[4px] top-[168px] w-[4px] h-[48px] rounded-l-md bg-zinc-600" />
        {/* Right side button */}
        <div className="absolute -right-[4px] top-[124px] w-[4px] h-[60px] rounded-r-md bg-zinc-600" />

        {/* Inner bezel */}
        <div className="rounded-[2.8rem] bg-black p-[6px]">
          {/* Screen */}
          <div className="relative rounded-[2.4rem] overflow-hidden bg-gradient-to-b from-zinc-900 to-zinc-950">
            {/* Dynamic Island */}
            <div className="absolute top-[10px] left-1/2 -translate-x-1/2 z-20">
              <div className="w-[105px] h-[28px] bg-black rounded-full flex items-center justify-center">
                <div className="w-[7px] h-[7px] rounded-full bg-zinc-900/80 ring-1 ring-zinc-700/50 ml-6" />
              </div>
            </div>

            {/* Status bar — 3-column: time | (island gap) | indicators */}
            <div className="absolute top-[12px] left-0 right-0 z-10 grid grid-cols-[1fr_120px_1fr] items-center px-6">
              <span className="text-[11px] text-white/80 font-semibold tracking-tight">9:41</span>
              <div />
              <div className="flex items-center justify-end gap-[5px]">
                {/* Signal bars */}
                <svg width="15" height="10" viewBox="0 0 16 10" className="text-white/70">
                  <rect x="0" y="7" width="3" height="3" rx="0.5" fill="currentColor" />
                  <rect x="4.5" y="4.5" width="3" height="5.5" rx="0.5" fill="currentColor" />
                  <rect x="9" y="2" width="3" height="8" rx="0.5" fill="currentColor" />
                  <rect x="13" y="0" width="3" height="10" rx="0.5" fill="currentColor" />
                </svg>
                {/* WiFi */}
                <svg width="13" height="10" viewBox="0 0 14 10" className="text-white/70" fill="none">
                  <circle cx="7" cy="8.5" r="1" fill="currentColor" />
                  <path d="M4.5 6.5a3.5 3.5 0 015 0" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                  <path d="M2.2 4a6.5 6.5 0 019.6 0" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
                {/* Battery */}
                <div className="flex items-center gap-[1px]">
                  <div className="w-[20px] h-[9px] rounded-[2.5px] border border-white/50 p-[1.5px]">
                    <div className="w-[70%] h-full rounded-[1px] bg-white/70" />
                  </div>
                  <div className="w-[1.5px] h-[3.5px] rounded-r-sm bg-white/40" />
                </div>
              </div>
            </div>

            {/* Screen content */}
            <div className="pt-[48px] pb-[18px]">
              {children}
            </div>

            {/* Home indicator */}
            <div className="absolute bottom-[6px] left-1/2 -translate-x-1/2 w-[110px] h-[4px] rounded-full bg-white/25" />
          </div>
        </div>
      </div>
    </div>
  );
}
