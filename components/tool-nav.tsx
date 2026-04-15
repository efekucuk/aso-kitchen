"use client";

import { Sparkles, Monitor, FileText, Code2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useWorkspace } from "@/lib/workspace-context";

const TOOLS = [
  { id: "icons" as const, label: "Icons", icon: Sparkles, soon: false },
  { id: "screenshots" as const, label: "Screenshots", icon: Monitor, soon: true },
  { id: "description" as const, label: "Description", icon: FileText, soon: true },
  { id: "api" as const, label: "API", icon: Code2, soon: true },
];

export function ToolNav() {
  const [state, dispatch] = useWorkspace();

  return (
    <div className="flex flex-col gap-0.5">
      {TOOLS.map((tool) => (
        <button
          key={tool.id}
          onClick={() => !tool.soon && dispatch({ type: "SET_TOOL", payload: tool.id })}
          disabled={tool.soon}
          className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
            state.activeTool === tool.id
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : tool.soon
              ? "text-muted-foreground/50 cursor-not-allowed"
              : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
          }`}
        >
          <tool.icon className="h-4 w-4" />
          <span className="flex-1 text-left">{tool.label}</span>
          {tool.soon && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 font-normal">
              Coming Soon
            </Badge>
          )}
        </button>
      ))}
    </div>
  );
}
