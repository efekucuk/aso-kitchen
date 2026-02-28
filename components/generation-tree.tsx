"use client";

import { useRef, useCallback, useState, useEffect } from "react";
import { TreeNodeCard } from "@/components/tree-node-card";
import { TreeConnector } from "@/components/tree-connector";
import { TreeSourceCard } from "@/components/tree-source-card";
import { BranchTabs } from "@/components/branch-tabs";
import {
  buildRenderList,
  getRoots,
  getChildren,
  getVisibleLeaf,
  getPathToNode,
} from "@/lib/tree-utils";
import type { TreeNode, Resolution } from "@/lib/types";
import { useWorkspace } from "@/lib/workspace-context";

interface GenerationTreeProps {
  tree: TreeNode[];
  generating?: boolean;
  onUpscale?: (nodeId: string, resultIndex: number, resolution: Resolution) => void;
  onRetry?: (nodeId: string, resultIndex: number) => void;
  onRemoveBg?: (nodeId: string, resultIndex: number) => void;
  onExportSizes?: (nodeId: string, resultIndex: number, packId: string) => void;
  onUseAsSource?: (nodeId: string, resultIndex: number, thumbUrl: string) => void;
  onPreviewMockup?: (imageUrl: string) => void;
  onDownloadAll?: (nodeId: string) => void;
  removingBgNodeId?: string | null;
  removingBgIndex?: number | null;
}

export function GenerationTree({
  tree,
  generating,
  onUpscale,
  onRetry,
  onRemoveBg,
  onExportSizes,
  onUseAsSource,
  onPreviewMockup,
  onDownloadAll,
  removingBgNodeId,
  removingBgIndex,
}: GenerationTreeProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const [, dispatch] = useWorkspace();
  const [selectedBranches, setSelectedBranches] = useState<Map<string, string>>(new Map());
  const prevTreeLenRef = useRef(tree.length);

  // Auto-select new branches when tree grows
  useEffect(() => {
    if (tree.length <= prevTreeLenRef.current) {
      prevTreeLenRef.current = tree.length;
      return;
    }
    prevTreeLenRef.current = tree.length;

    const newest = tree.reduce((latest, n) =>
      n.createdAt > latest.createdAt ? n : latest
    );
    const path = getPathToNode(tree, newest.id);

    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync branch selection to match new node's path
    setSelectedBranches((prev) => {
      const next = new Map(prev);
      let changed = false;
      for (let i = 0; i < path.length - 1; i++) {
        const parent = path[i];
        const child = path[i + 1];
        const siblings = getChildren(tree, parent.id);
        if (siblings.length >= 2 && next.get(parent.id) !== child.id) {
          next.set(parent.id, child.id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [tree]);

  // Cleanup stale selections when nodes are removed
  useEffect(() => {
    const nodeIds = new Set(tree.map((n) => n.id));

    // eslint-disable-next-line react-hooks/set-state-in-effect -- remove entries for deleted nodes
    setSelectedBranches((prev) => {
      let changed = false;
      for (const [parentId, childId] of prev) {
        if (!nodeIds.has(parentId) || !nodeIds.has(childId)) {
          changed = true;
          break;
        }
      }
      if (!changed) return prev;

      const next = new Map(prev);
      for (const [parentId, childId] of next) {
        if (!nodeIds.has(parentId) || !nodeIds.has(childId)) {
          next.delete(parentId);
        }
      }
      return next;
    });
  }, [tree]);

  // Handle branch tab selection
  const handleBranchSelect = useCallback(
    (parentNodeId: string, childId: string) => {
      setSelectedBranches((prev) => {
        const next = new Map(prev);
        next.set(parentNodeId, childId);
        return next;
      });

      // Sync activeNodeId to the leaf of the selected branch
      const tempSelections = new Map(selectedBranches);
      tempSelections.set(parentNodeId, childId);
      const leaf = getVisibleLeaf(tree, tempSelections);
      if (leaf) {
        dispatch({ type: "SET_ACTIVE_NODE_ID", payload: leaf.id });
      }
    },
    [tree, selectedBranches, dispatch]
  );

  // Check if any root node has a source image (remix/liveops)
  const roots = getRoots(tree);
  // Show the original source card if all roots share the same source image
  const rootSourceUrl = (() => {
    const sourceUrls = roots
      .map((r) => r.input.sourceImageUrl)
      .filter(Boolean) as string[];
    if (sourceUrls.length === 0) return undefined;
    // All roots use the same source image — show it once at the top
    const allSame = sourceUrls.every((url) => url === sourceUrls[0]);
    return allSame ? sourceUrls[0] : undefined;
  })();

  // "Refine from original" — re-attach the original source image to the composer
  const handleRefineSource = useCallback(() => {
    if (!rootSourceUrl) return;
    dispatch({
      type: "ATTACH_IMAGE",
      payload: { url: rootSourceUrl, source: "appstore" },
    });
  }, [rootSourceUrl, dispatch]);

  const renderList = buildRenderList(tree, selectedBranches);

  if (renderList.length === 0) return null;

  return (
    <div className="flex flex-col items-center gap-0 w-full">
      {/* Source image card at top of tree */}
      {rootSourceUrl && (
        <>
          <TreeSourceCard
            imageUrl={rootSourceUrl}
            generating={generating}
            onRefine={handleRefineSource}
          />
          <TreeConnector />
        </>
      )}
      {renderList.map((entry, index) => {
        if (entry.type === "node") {
          const { node } = entry;
          const isFirst = index === 0;
          const showConnector = !isFirst && node.parentId !== null;
          const isSubsequentRoot = !isFirst && node.parentId === null;
          // Don't show connector if the previous entry was a fork (tabs already show the connection)
          const prevIsFork = index > 0 && renderList[index - 1].type === "fork";

          return (
            <div key={node.id} className="w-full flex flex-col items-center">
              {(showConnector || isSubsequentRoot) && !prevIsFork && (
                <TreeConnector generating={node.generating} />
              )}
              <TreeNodeCard
                node={node}
                tree={tree}
                generating={generating}
                onUpscale={onUpscale}
                onRetry={onRetry}
                onRemoveBg={onRemoveBg}
                onExportSizes={onExportSizes}
                onUseAsSource={onUseAsSource}
                onPreviewMockup={onPreviewMockup}
                onDownloadAll={onDownloadAll}
                removingBgNodeId={removingBgNodeId}
                removingBgIndex={removingBgIndex}
              />
            </div>
          );
        }

        // Fork entry — render tabs
        const { parentNodeId, children, selectedChildId } = entry;
        return (
          <div key={`fork-${parentNodeId}`} className="w-full flex flex-col items-center">
            <TreeConnector />
            <BranchTabs
              tree={tree}
              branches={children}
              selectedChildId={selectedChildId}
              onSelect={(childId) => handleBranchSelect(parentNodeId, childId)}
            />
            <TreeConnector />
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
}
