"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ArrowUpCircle } from "lucide-react";
import type { Resolution } from "@/lib/types";

const OPTIONS: { value: Resolution; label: string; size: string }[] = [
  { value: "1K", label: "1K", size: "1024px" },
  { value: "2K", label: "2K", size: "2048px" },
  { value: "4K", label: "4K", size: "4096px" },
];

interface UpscaleDropdownProps {
  onUpscale: (resolution: Resolution) => void;
  currentResolution?: Resolution;
}

export function UpscaleDropdown({
  onUpscale,
  currentResolution,
}: UpscaleDropdownProps) {
  const available = OPTIONS.filter((o) => o.value !== currentResolution);

  if (available.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex h-8 items-center gap-1.5 rounded-lg bg-white/15 backdrop-blur-sm px-2.5 text-white hover:bg-white/25 transition-colors">
          <ArrowUpCircle className="h-4 w-4" />
          <span className="text-sm font-medium">Upscale</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[120px]">
        {available.map((opt) => (
          <DropdownMenuItem
            key={opt.value}
            onClick={() => onUpscale(opt.value)}
            className="flex items-center justify-between text-sm"
          >
            <span>{opt.label}</span>
            <span className="text-muted-foreground ml-3">{opt.size}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
