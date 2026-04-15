"use client";

import { useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { CreditCard, Settings, LogOut, ChevronDown, Shield, Sparkles } from "lucide-react";
import { UsageDialog } from "@/components/usage-dialog";
import { SettingsDialog } from "@/components/settings-dialog";
import { useUsage } from "@/lib/use-usage";
import { clearRefCache } from "@/lib/ref-image-cache";

const PLAN_COLORS: Record<string, string> = {
  free: "bg-muted text-muted-foreground",
  pro: "bg-primary/10 text-primary border-primary/20",
  studio: "bg-primary/15 text-primary border-primary/25",
};

const PLAN_PILL: Record<string, string> = {
  free: "bg-muted/80 text-muted-foreground border-border",
  pro: "bg-primary/10 text-primary border-primary/20",
  studio: "bg-primary/10 text-primary border-primary/20",
};

export function UserMenu() {
  const { data: session, status } = useSession();
  const { usage } = useUsage();
  const [usageOpen, setUsageOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Show a shimmer placeholder while the session is hydrating
  if (status === "loading") {
    return <div className="h-8 w-8 animate-pulse bg-muted rounded-full" />;
  }

  const plan = usage?.plan || "free";
  const planLabel = plan.charAt(0).toUpperCase() + plan.slice(1);
  const userName = session?.user?.name || "User";
  const userEmail = session?.user?.email || "";
  const userInitial = userName[0]?.toUpperCase() || "U";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex items-center gap-1.5 rounded-full border border-border bg-background pl-1 pr-2.5 py-1 hover:bg-accent/50 transition-colors outline-none">
            <Avatar className="h-6 w-6 shrink-0">
              {session?.user?.image ? (
                <img
                  src={session.user.image}
                  alt=""
                  className="h-full w-full rounded-full"
                />
              ) : (
                <AvatarFallback className="bg-accent text-[10px] font-semibold">
                  {userInitial}
                </AvatarFallback>
              )}
            </Avatar>
            {plan !== "free" && (
              <span
                className={`text-[10px] font-semibold leading-none px-1.5 py-0.5 rounded-full border ${PLAN_PILL[plan]}`}
              >
                {planLabel}
              </span>
            )}
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64" sideOffset={8}>
          <DropdownMenuLabel className="font-normal">
            <div className="flex items-center gap-3 py-1">
              <Avatar className="h-9 w-9 shrink-0">
                {session?.user?.image ? (
                  <img
                    src={session.user.image}
                    alt=""
                    className="h-full w-full rounded-full"
                  />
                ) : (
                  <AvatarFallback className="bg-accent text-xs font-semibold">
                    {userInitial}
                  </AvatarFallback>
                )}
              </Avatar>
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-medium text-foreground truncate">
                  {userName}
                </span>
                <span className="text-xs text-muted-foreground truncate">
                  {userEmail}
                </span>
                {usage && (
                  <span
                    className={`text-[10px] mt-0.5 ${
                      usage.remaining <= 0
                        ? "text-red-500 font-medium"
                        : usage.remaining / usage.monthlyCredits < 0.1
                        ? "text-red-400"
                        : usage.remaining / usage.monthlyCredits < 0.3
                        ? "text-amber-400"
                        : "text-muted-foreground"
                    }`}
                  >
                    {usage.remaining} credits remaining
                  </span>
                )}
              </div>
              <Badge
                variant="outline"
                className={`ml-auto shrink-0 text-[10px] px-1.5 ${PLAN_COLORS[plan] || PLAN_COLORS.free}`}
              >
                {planLabel}
              </Badge>
            </div>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          {session?.user?.isAdmin && (
            <DropdownMenuItem asChild className="gap-2 cursor-pointer">
              <a href="/admin">
                <Shield className="h-4 w-4 text-muted-foreground" />
                Admin
              </a>
            </DropdownMenuItem>
          )}

          {plan === "free" && (
            <DropdownMenuItem onClick={() => setUsageOpen(true)} className="gap-2 cursor-pointer text-primary">
              <Sparkles className="h-4 w-4" />
              Upgrade to Pro
            </DropdownMenuItem>
          )}

          <DropdownMenuItem onClick={() => setUsageOpen(true)} className="gap-2 cursor-pointer">
            <CreditCard className="h-4 w-4 text-muted-foreground" />
            Billing & Usage
          </DropdownMenuItem>

          <DropdownMenuItem onClick={() => setSettingsOpen(true)} className="gap-2 cursor-pointer">
            <Settings className="h-4 w-4 text-muted-foreground" />
            Settings
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => {
              clearRefCache(session?.user?.id);
              // Clear history localStorage cache
              const userId = session?.user?.id;
              if (userId) {
                try { localStorage.removeItem(`asokitchen:history:${userId}`); } catch {}
              }
              try { localStorage.removeItem("asokitchen:history"); } catch {}
              // Clear settings cache
              try { localStorage.removeItem("asokitchen:settings"); } catch {}
              signOut({ callbackUrl: "/auth/signin" });
            }}
            className="gap-2 cursor-pointer text-muted-foreground"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <UsageDialog open={usageOpen} onOpenChange={setUsageOpen} />
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </>
  );
}
