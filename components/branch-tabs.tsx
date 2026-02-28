"use client";

import { motion } from "motion/react";
import { isGeneratingInSubtree } from "@/lib/tree-utils";
import type { TreeNode } from "@/lib/types";

interface BranchTabsProps {
  tree: TreeNode[];
  branches: TreeNode[];
  selectedChildId: string;
  onSelect: (childId: string) => void;
}

function getBranchLabel(node: TreeNode, index: number): string {
  const prompt = node.input.prompt?.trim();
  if (prompt) {
    return prompt.length > 20 ? prompt.slice(0, 20) + "\u2026" : prompt;
  }
  return `Branch ${index + 1}`;
}

export function BranchTabs({
  tree,
  branches,
  selectedChildId,
  onSelect,
}: BranchTabsProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="w-full"
    >
      <div className="mx-auto w-fit flex gap-1 overflow-x-auto scrollbar-none max-w-full px-2 py-1">
        {branches.map((child, i) => {
          const isSelected = child.id === selectedChildId;
          const generating = isGeneratingInSubtree(tree, child.id);

          return (
            <button
              key={child.id}
              onClick={() => onSelect(child.id)}
              className={`relative flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                isSelected
                  ? "bg-primary/10 text-primary border-primary/30"
                  : "bg-muted/50 text-muted-foreground border-transparent hover:bg-muted hover:border-border"
              }`}
            >
              {generating && !isSelected && (
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary" />
                </span>
              )}
              {getBranchLabel(child, i)}
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}
