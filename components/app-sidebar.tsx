"use client";

import { useState, useMemo, useEffect } from "react";
import { useSession, signOut } from "next-auth/react";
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
} from "@/components/ui/sidebar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Plus,
  Search,
  ChevronRight,
  CreditCard,
  Settings,
  LogOut,
} from "lucide-react";
import { SidebarHistoryItem } from "@/components/sidebar-history-item";
import { ToolNav } from "@/components/tool-nav";
import { UsageDialog } from "@/components/usage-dialog";
import { SettingsDialog } from "@/components/settings-dialog";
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
  const { data: session } = useSession();
  const [search, setSearch] = useState("");
  const [sidebarTab, setSidebarTab] = useState<"history" | "library">("history");
  const [usageOpen, setUsageOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creditInfo, setCreditInfo] = useState<{
    remaining: number;
    total: number;
    plan: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/usage")
      .then((r) => r.json())
      .then((data) => {
        if (data.credits) {
          setCreditInfo({
            remaining: data.credits.remaining,
            total: data.credits.monthlyCredits,
            plan: data.plan,
          });
        }
      })
      .catch(() => {});
  }, []);

  const filtered = search
    ? history.filter((h) =>
        h.label.toLowerCase().includes(search.toLowerCase())
      )
    : history;

  const groups = groupHistoryByDate(filtered);

  const allImages = useMemo(
    () =>
      history.flatMap((item) =>
        item.results.map((r) => ({
          imageUrl: r.imageUrl,
          thumbnailDataUrl: r.thumbnailDataUrl,
          historyId: item.id,
          label: item.label,
        }))
      ),
    [history]
  );

  return (
    <Sidebar className="border-r border-border">
      <SidebarHeader className="p-4 pb-3">
        <div className="flex items-center gap-2.5 mb-4">
          <span className="text-sm font-semibold">ASO Kitchen</span>
        </div>

        <ToolNav />

        <div className="mt-3" />

        <button
          onClick={onNewGeneration}
          className="flex items-center justify-center gap-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          New Generation
        </button>

        <Tabs
          value={sidebarTab}
          onValueChange={(v) => setSidebarTab(v as "history" | "library")}
          className="mt-3"
        >
          <TabsList className="w-full">
            <TabsTrigger value="history" className="flex-1">
              History
            </TabsTrigger>
            <TabsTrigger value="library" className="flex-1">
              Library
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </SidebarHeader>

      <SidebarContent>
        {sidebarTab === "history" ? (
          <>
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
          </>
        ) : (
          <ScrollArea className="flex-1 px-2">
            {allImages.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm text-muted-foreground">
                  No images yet
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 p-2">
                {allImages.map((img, i) => (
                  <button
                    key={`${img.historyId}-${i}`}
                    onClick={() => onSelect(img.historyId)}
                    className="aspect-square rounded-lg border border-border overflow-hidden checkerboard hover:ring-2 hover:ring-ring transition-shadow"
                    title={img.label}
                  >
                    <img
                      src={img.thumbnailDataUrl || img.imageUrl}
                      alt={img.label}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </ScrollArea>
        )}
      </SidebarContent>

      <SidebarFooter className="p-3 border-t border-border">
        <Popover>
          <PopoverTrigger asChild>
            <button className="flex items-center gap-2.5 w-full rounded-lg px-2 py-2 hover:bg-accent/50 transition-colors text-left">
              <Avatar className="h-8 w-8 shrink-0">
                {session?.user?.image ? (
                  <img src={session.user.image} alt="" className="h-full w-full rounded-full" />
                ) : (
                  <AvatarFallback className="bg-accent text-xs font-semibold">
                    {session?.user?.name?.[0]?.toUpperCase() || "U"}
                  </AvatarFallback>
                )}
              </Avatar>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-xs font-medium text-foreground truncate">
                  {creditInfo
                    ? `${creditInfo.plan.charAt(0).toUpperCase() + creditInfo.plan.slice(1)} Plan`
                    : "Loading..."}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {creditInfo
                    ? `${creditInfo.total - creditInfo.remaining}/${creditInfo.total} credits`
                    : "..."}
                </span>
              </div>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align="start"
            className="w-64 p-0"
            sideOffset={8}
          >
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium">Credits</span>
                <span className="text-[10px] text-muted-foreground">
                  {creditInfo
                    ? `${creditInfo.total - creditInfo.remaining} / ${creditInfo.total} used`
                    : "..."}
                </span>
              </div>
              <Progress
                value={
                  creditInfo
                    ? ((creditInfo.total - creditInfo.remaining) / creditInfo.total) * 100
                    : 0
                }
                className="h-1.5"
              />
            </div>
            <Separator />
            <div className="p-1.5">
              <button
                onClick={() => setUsageOpen(true)}
                className="flex items-center gap-2 w-full rounded-md px-2.5 py-2 text-sm text-foreground hover:bg-accent transition-colors"
              >
                <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                Manage Billing
              </button>
              <button
                onClick={() => setSettingsOpen(true)}
                className="flex items-center gap-2 w-full rounded-md px-2.5 py-2 text-sm text-foreground hover:bg-accent transition-colors"
              >
                <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                Settings
              </button>
            </div>
            <Separator />
            <div className="p-1.5">
              <button
                onClick={() => signOut({ callbackUrl: "/auth/signin" })}
                className="flex items-center gap-2 w-full rounded-md px-2.5 py-2 text-sm text-foreground hover:bg-accent transition-colors"
              >
                <LogOut className="h-3.5 w-3.5 text-muted-foreground" />
                Sign out
              </button>
            </div>
          </PopoverContent>
        </Popover>
      </SidebarFooter>

      <UsageDialog open={usageOpen} onOpenChange={setUsageOpen} />
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </Sidebar>
  );
}
