"use client";

import { Blend, Palette, Sparkles, Trash2, Star } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { HistoryItem } from "@/lib/types";

const MODE_ICONS = {
  remix: <Blend className="h-3.5 w-3.5" />,
  liveops: <Palette className="h-3.5 w-3.5" />,
  create: <Sparkles className="h-3.5 w-3.5" />,
};

function timeAgo(ts: number): string {
  const seconds = Math.floor((Date.now() - ts) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

interface SidebarHistoryItemProps {
  item: HistoryItem;
  active: boolean;
  onClick: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
}

export function SidebarHistoryItem({
  item,
  active,
  onClick,
  onDelete,
  onToggleFavorite,
}: SidebarHistoryItemProps) {
  const thumbnail =
    item.results[0]?.thumbnailDataUrl || item.results[0]?.imageUrl;

  return (
    <DropdownMenu>
      <div
        onClick={onClick}
        className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-2 cursor-pointer transition-colors ${
          active
            ? "bg-sidebar-accent text-sidebar-accent-foreground"
            : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
        }`}
      >
        {/* Thumbnail */}
        <div className="h-8 w-8 shrink-0 rounded-md overflow-hidden bg-muted checkerboard">
          {thumbnail && (
            <img
              src={thumbnail}
              alt=""
              className="h-full w-full object-cover"
            />
          )}
        </div>

        {/* Label + meta */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate leading-tight">
            {item.label}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-muted-foreground">
              {MODE_ICONS[item.mode]}
            </span>
            <span className="text-xs text-muted-foreground">
              {timeAgo(item.createdAt)}
            </span>
            {item.favorite && (
              <Star className="h-3 w-3 text-foreground fill-foreground" />
            )}
          </div>
        </div>

        {/* Context menu trigger */}
        <DropdownMenuTrigger asChild>
          <button
            onClick={(e) => e.stopPropagation()}
            className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
              <circle cx="6" cy="2" r="1" />
              <circle cx="6" cy="6" r="1" />
              <circle cx="6" cy="10" r="1" />
            </svg>
          </button>
        </DropdownMenuTrigger>
      </div>

      <DropdownMenuContent
        align="end"
        className="min-w-[140px]"
      >
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          className="text-sm"
        >
          <Star className="h-3.5 w-3.5 mr-2" />
          {item.favorite ? "Unfavorite" : "Favorite"}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="text-sm text-destructive focus:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5 mr-2" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
