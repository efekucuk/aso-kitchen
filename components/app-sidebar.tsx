"use client";

import { useState } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import {
  Plus,
  Search,
} from "lucide-react";
import Image from "next/image";
import { SidebarHistoryItem } from "@/components/sidebar-history-item";
import { ToolNav } from "@/components/tool-nav";
import { groupHistoryByDate } from "@/lib/storage";
import type { HistoryItem } from "@/lib/types";

interface AppSidebarProps {
  history: HistoryItem[];
  activeId: string | null;
  generating: boolean;
  onSelect: (id: string) => void;
  onNewGeneration: () => void;
  onDelete: (id: string) => void;
  onTogglePin: (id: string) => void;
  onRename: (id: string, label: string) => void;
}

export function AppSidebar({
  history,
  activeId,
  generating,
  onSelect,
  onNewGeneration,
  onDelete,
  onTogglePin,
  onRename,
}: AppSidebarProps) {
  const [search, setSearch] = useState("");
  const { isMobile, setOpenMobile } = useSidebar();

  const filtered = search
    ? history.filter((h) => {
        const q = search.toLowerCase();
        return (
          h.label.toLowerCase().includes(q) ||
          (h.input.prompt?.toLowerCase().includes(q) ?? false) ||
          (h.input.appName?.toLowerCase().includes(q) ?? false)
        );
      })
    : history;

  const groups = groupHistoryByDate(filtered);

  return (
    <Sidebar className="border-r border-border">
      <SidebarHeader className="p-4 pb-3">
        <div className="flex items-center gap-2.5 mb-4">
          <Image
            src="/asokitchen-icon.png"
            alt="ASO Kitchen"
            width={24}
            height={24}
            className="rounded-md"
          />
          <span className="text-sm font-semibold">aso.kitchen</span>
        </div>

        <ToolNav />

        <div className="mt-3" />

        <button
          onClick={() => {
            if (generating) return;
            onNewGeneration();
            if (isMobile) setOpenMobile(false);
          }}
          disabled={generating}
          title="New Session (Ctrl+N)"
          className={`flex items-center justify-center gap-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium transition-colors active:scale-[0.98] ${
            generating
              ? "text-muted-foreground cursor-not-allowed opacity-50"
              : "text-foreground hover:bg-muted"
          }`}
        >
          <Plus className="h-4 w-4" />
          New Session
          <kbd className="ml-auto text-[10px] text-muted-foreground/60 font-mono tracking-tight">
            Ctrl+N
          </kbd>
        </button>

      </SidebarHeader>

      <SidebarContent>
        <div className="px-4 pb-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="h-8 pl-8 bg-background border-border text-sm placeholder:text-muted-foreground"
            />
          </div>
        </div>

        <ScrollArea className="flex-1 px-2">
          {groups.length === 0 && (
            <div className="px-4 py-8 text-center">
              <p className="text-sm text-muted-foreground">
                {search ? "No results found" : "No sessions yet"}
              </p>
            </div>
          )}

          {groups.map((group) => (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel className="text-xs text-muted-foreground uppercase tracking-wider px-2.5 mb-0.5">
                {group.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => (
                    <SidebarMenuItem key={item.id}>
                      <SidebarHistoryItem
                        item={item}
                        active={activeId === item.id}
                        disabled={generating}
                        onClick={() => {
                          if (!generating) {
                            onSelect(item.id);
                            if (isMobile) setOpenMobile(false);
                          }
                        }}
                        onDelete={() => onDelete(item.id)}
                        onTogglePin={() => onTogglePin(item.id)}
                        onRename={(label) => onRename(item.id, label)}
                      />
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </ScrollArea>
      </SidebarContent>

      <SidebarFooter className="px-4 py-2.5 border-t border-border">
        <p className="text-[10px] text-muted-foreground/60 leading-relaxed">
          Results may vary. Review before publishing.
        </p>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
