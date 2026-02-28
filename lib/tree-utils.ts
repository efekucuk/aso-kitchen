import type {
  TreeNode,
  TreeNodeSnapshot,
  HistoryItem,
  HistoryResult,
  GenerationResult,
} from "@/lib/types";

export type RenderEntry =
  | { type: "node"; node: TreeNode; depth: number }
  | { type: "fork"; parentNodeId: string; children: TreeNode[]; selectedChildId: string; depth: number };

/** Get root nodes (no parent). */
export function getRoots(tree: TreeNode[]): TreeNode[] {
  return tree.filter((n) => n.parentId === null);
}

/** Get direct children of a node. */
export function getChildren(tree: TreeNode[], nodeId: string): TreeNode[] {
  return tree.filter((n) => n.parentId === nodeId);
}

/** Get the path from a root down to the given node (inclusive). */
export function getPathToNode(tree: TreeNode[], nodeId: string): TreeNode[] {
  const path: TreeNode[] = [];
  let current = tree.find((n) => n.id === nodeId);
  while (current) {
    path.unshift(current);
    current = current.parentId
      ? tree.find((n) => n.id === current!.parentId)
      : undefined;
  }
  return path;
}

/** Get all leaf nodes (no children). */
export function getLeaves(tree: TreeNode[]): TreeNode[] {
  const parentIds = new Set(tree.map((n) => n.parentId).filter(Boolean));
  return tree.filter((n) => !parentIds.has(n.id));
}

/** Get the most recently created leaf node. */
export function getLatestLeaf(tree: TreeNode[]): TreeNode | undefined {
  const leaves = getLeaves(tree);
  if (leaves.length === 0) return undefined;
  return leaves.reduce((latest, n) =>
    n.createdAt > latest.createdAt ? n : latest
  );
}

/**
 * Build a flat render list via DFS traversal.
 * When `selectedBranches` is provided, fork points (nodes with 2+ children)
 * emit a `fork` entry and only recurse into the selected branch.
 * Linear chains produce zero fork entries — fully backward compatible.
 */
export function buildRenderList(
  tree: TreeNode[],
  selectedBranches?: Map<string, string>
): RenderEntry[] {
  const result: RenderEntry[] = [];
  const roots = getRoots(tree);

  function dfs(node: TreeNode, depth: number) {
    result.push({ type: "node", node, depth });
    const children = getChildren(tree, node.id);
    // Sort children by createdAt so oldest branch renders first
    children.sort((a, b) => a.createdAt - b.createdAt);

    if (children.length === 0) return;

    if (children.length === 1) {
      // Linear chain — no fork entry
      dfs(children[0], depth + 1);
    } else {
      // Fork point — emit fork entry, recurse only selected branch
      const selectedId = selectedBranches?.get(node.id) ?? children[children.length - 1].id;
      result.push({
        type: "fork",
        parentNodeId: node.id,
        children,
        selectedChildId: selectedId,
        depth: depth + 1,
      });
      const selected = children.find((c) => c.id === selectedId) ?? children[children.length - 1];
      dfs(selected, depth + 1);
    }
  }

  roots.sort((a, b) => a.createdAt - b.createdAt);
  for (const root of roots) {
    dfs(root, 0);
  }

  return result;
}

/**
 * Walk from root following branch selections to find the leaf
 * of the currently visible path.
 */
export function getVisibleLeaf(
  tree: TreeNode[],
  selectedBranches: Map<string, string>
): TreeNode | undefined {
  const roots = getRoots(tree);
  if (roots.length === 0) return undefined;

  // Follow from the latest root
  let current: TreeNode = roots.reduce((latest, n) =>
    n.createdAt > latest.createdAt ? n : latest
  );

  while (true) {
    const children = getChildren(tree, current.id);
    if (children.length === 0) return current;

    if (children.length === 1) {
      current = children[0];
    } else {
      children.sort((a, b) => a.createdAt - b.createdAt);
      const selectedId = selectedBranches.get(current.id);
      current = children.find((c) => c.id === selectedId) ?? children[children.length - 1];
    }
  }
}

/**
 * Recursively check if any node in a subtree has `generating: true`.
 */
export function isGeneratingInSubtree(tree: TreeNode[], nodeId: string): boolean {
  const node = tree.find((n) => n.id === nodeId);
  if (!node) return false;
  if (node.generating) return true;
  const children = getChildren(tree, nodeId);
  return children.some((child) => isGeneratingInSubtree(tree, child.id));
}

/**
 * Convert a legacy HistoryItem (no tree field) into a single-node tree.
 * Also handles items that already have a tree field.
 */
export function historyItemToTree(item: HistoryItem): TreeNode[] {
  if (item.tree && item.tree.length > 0) {
    return item.tree.map((snapshot) => ({
      id: snapshot.id,
      parentId: snapshot.parentId,
      parentResultIndex: snapshot.parentResultIndex,
      input: snapshot.input,
      results: snapshot.results.map((r) => ({
        imageUrl: r.imageUrl,
        status: "succeeded" as const,
        resolution: r.resolution,
      })),
      createdAt: snapshot.createdAt,
      generating: false,
      error: null,
    }));
  }

  // Legacy item → single root node
  return [
    {
      id: item.id,
      parentId: null,
      parentResultIndex: null,
      input: {
        prompt: item.input.prompt,
        sourceImageUrl: item.input.sourceImageUrl,
        theme: item.input.theme,
        mode: item.mode,
        batchSize: item.input.batchSize,
      },
      results: item.results.map((r) => ({
        imageUrl: r.imageUrl,
        status: "succeeded" as const,
        resolution: r.resolution,
      })),
      createdAt: item.createdAt,
      generating: false,
      error: null,
    },
  ];
}

/**
 * Convert tree nodes into snapshots for persistence.
 * Only includes nodes with at least one succeeded result.
 */
export function treeToSnapshots(tree: TreeNode[]): TreeNodeSnapshot[] {
  return tree
    .filter((n) => n.results.some((r) => r.status === "succeeded" && r.imageUrl))
    .map((n) => ({
      id: n.id,
      parentId: n.parentId,
      parentResultIndex: n.parentResultIndex,
      input: n.input,
      results: n.results
        .filter((r) => r.status === "succeeded" && r.imageUrl)
        .map((r) => ({
          imageUrl: r.imageUrl!,
          resolution: r.resolution || "1K",
        })),
      createdAt: n.createdAt,
    }));
}

/**
 * Get the latest leaf's succeeded results (for sidebar thumbnails / flat results compat).
 */
export function getLatestLeafResults(tree: TreeNode[]): GenerationResult[] {
  const leaf = getLatestLeaf(tree);
  return leaf ? leaf.results : [];
}

/**
 * Find the parent result image URL that spawned a given node.
 */
export function getParentResultThumb(
  tree: TreeNode[],
  node: TreeNode
): string | undefined {
  if (!node.parentId || node.parentResultIndex === null) return undefined;
  const parent = tree.find((n) => n.id === node.parentId);
  if (!parent) return undefined;
  const result = parent.results[node.parentResultIndex];
  return result?.imageUrl;
}

/**
 * Collect all succeeded HistoryResults from the latest leaf for saving.
 */
export function collectLeafHistoryResults(
  tree: TreeNode[]
): HistoryResult[] {
  const leaf = getLatestLeaf(tree);
  if (!leaf) return [];
  return leaf.results
    .filter((r) => r.status === "succeeded" && r.imageUrl)
    .map((r) => ({
      imageUrl: r.imageUrl!,
      resolution: r.resolution || "1K",
    }));
}
