"use client";

import { useState } from "react";
import { HomeScreenPreview } from "@/components/home-screen-preview";
import { AppStorePreview } from "@/components/app-store-preview";

interface PreviewMockupProps {
  iconUrl: string;
  appName?: string;
  genre?: string;
}

export function PreviewMockup({ iconUrl, appName, genre }: PreviewMockupProps) {
  const [tab, setTab] = useState<"homescreen" | "appstore">("homescreen");

  return (
    <div className="flex flex-col items-center gap-5 py-4">
      <div className="inline-flex items-center rounded-lg border border-border bg-card/60 p-0.5">
        <button
          onClick={() => setTab("homescreen")}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            tab === "homescreen"
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Home Screen
        </button>
        <button
          onClick={() => setTab("appstore")}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            tab === "appstore"
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          App Store
        </button>
      </div>

      {tab === "homescreen" ? (
        <HomeScreenPreview iconUrl={iconUrl} appName={appName} />
      ) : (
        <AppStorePreview iconUrl={iconUrl} appName={appName} genre={genre} />
      )}
    </div>
  );
}
