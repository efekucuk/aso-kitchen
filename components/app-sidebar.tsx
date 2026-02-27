"use client";

import { useState } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Plus, Search } from "lucide-react";
import { SidebarHistoryItem } from "@/components/sidebar-history-item";
import { groupHistoryByDate } from "@/lib/storage";
import type { HistoryItem } from "@/lib/types";

interface AppSidebarProps {
  history: HistoryItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNewGeneration: () => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (id: string) => void;
}

export function AppSidebar({
  history,
  activeId,
  onSelect,
  onNewGeneration,
  onDelete,
  onToggleFavorite,
}: AppSidebarProps) {
  const [search, setSearch] = useState("");

  const filtered = search
    ? history.filter((h) =>
        h.label.toLowerCase().includes(search.toLowerCase())
      )
    : history;

  const groups = groupHistoryByDate(filtered);

  return (
    <Sidebar className="border-r border-border">
      <SidebarHeader className="p-4 pb-3">
        <div className="flex items-center gap-2.5 mb-4">
          <span className="text-sm font-semibold">IconForge</span>
        </div>

        <button
          onClick={onNewGeneration}
          className="flex items-center justify-center gap-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          New Generation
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
                {search ? "No results found" : "No history yet"}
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
                        onClick={() => onSelect(item.id)}
                        onDelete={() => onDelete(item.id)}
                        onToggleFavorite={() => onToggleFavorite(item.id)}
                      />
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </ScrollArea>
      </SidebarContent>
    </Sidebar>
  );
}
