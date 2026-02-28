"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Blend, Palette, Sparkles, Trash2, Pin, Pencil } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  disabled?: boolean;
  onClick: () => void;
  onDelete: () => void;
  onTogglePin: () => void;
  onRename: (label: string) => void;
}

export function SidebarHistoryItem({
  item,
  active,
  disabled,
  onClick,
  onDelete,
  onTogglePin,
  onRename,
}: SidebarHistoryItemProps) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(item.label);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const thumbnail =
    item.results[0]?.thumbnailDataUrl || item.results[0]?.imageUrl;

  const startEditing = useCallback(() => {
    setEditValue(item.label);
    setEditing(true);
  }, [item.label]);

  const commitEdit = useCallback(() => {
    setEditing(false);
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== item.label) {
      onRename(trimmed);
    }
  }, [editValue, item.label, onRename]);

  const cancelEdit = useCallback(() => {
    setEditing(false);
    setEditValue(item.label);
  }, [item.label]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  return (
    <DropdownMenu>
      <div
        onClick={disabled ? undefined : onClick}
        className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors ${
          disabled
            ? "cursor-not-allowed opacity-50"
            : active
              ? "bg-sidebar-accent text-sidebar-accent-foreground cursor-pointer"
              : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground cursor-pointer"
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
          {editing ? (
            <input
              ref={inputRef}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitEdit();
                if (e.key === "Escape") cancelEdit();
                e.stopPropagation();
              }}
              onClick={(e) => e.stopPropagation()}
              maxLength={60}
              className="w-full text-sm font-medium leading-tight bg-transparent border-b border-primary outline-none px-0 py-0"
            />
          ) : (
            <p
              className="text-sm font-medium truncate leading-tight"
              onDoubleClick={(e) => {
                e.stopPropagation();
                startEditing();
              }}
            >
              {item.label}
            </p>
          )}
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-muted-foreground">
              {MODE_ICONS[item.mode]}
            </span>
            <span className="text-xs text-muted-foreground">
              {timeAgo(item.createdAt)}
            </span>
            {item.pinned && (
              <Pin className="h-3 w-3 text-foreground fill-foreground" />
            )}
          </div>
        </div>

        {/* Context menu trigger */}
        <DropdownMenuTrigger asChild>
          <button
            onClick={(e) => e.stopPropagation()}
            className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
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
            onTogglePin();
          }}
          className="text-sm"
        >
          <Pin className="h-3.5 w-3.5 mr-2" />
          {item.pinned ? "Unpin" : "Pin"}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            startEditing();
          }}
          className="text-sm"
        >
          <Pencil className="h-3.5 w-3.5 mr-2" />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            setShowDeleteConfirm(true);
          }}
          className="text-sm text-destructive focus:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5 mr-2" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete session?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this generation session. This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                onDelete();
                setShowDeleteConfirm(false);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DropdownMenu>
  );
}
