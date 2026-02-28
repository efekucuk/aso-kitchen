"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Workspace } from "@/components/workspace";
import {
  WorkspaceProvider,
  useWorkspace,
} from "@/lib/workspace-context";
import { useHistoryV2 } from "@/lib/use-history-v2";
import { useGeneration } from "@/lib/use-generation";
import { inferGenerateParams } from "@/lib/infer-mode";
import { generateItemLabel, generateThumbnail } from "@/lib/storage";
import { downloadAllAsZip, exportPack, EXPORT_PACKS } from "@/lib/export";
import { toast } from "sonner";
import { loadSavedSettings } from "@/components/settings-dialog";
import { UsageDialog } from "@/components/usage-dialog";
import { UserMenu } from "@/components/user-menu";
import { UsageProvider, useUsage } from "@/lib/use-usage";
import {
  treeToSnapshots,
  historyItemToTree,
  getLatestLeaf,
  collectLeafHistoryResults,
} from "@/lib/tree-utils";
import type {
  Resolution,
  HistoryItem,
  HistoryResult,
  TreeNode,
  GenerationResult,
  Mode,
  BatchSize,
} from "@/lib/types";

const TOOL_LABELS: Record<string, string> = {
  icons: "Icons",
  screenshots: "Screenshots",
  description: "Description",
  api: "API",
};

function ASOKitchenInner() {
  const [state, dispatch] = useWorkspace();
  const [headerUsageOpen, setHeaderUsageOpen] = useState(false);
  const [headerUsageOutOfCredits, setHeaderUsageOutOfCredits] = useState(false);
  const { usage, loading: usageLoading, refreshUsage } = useUsage();

  const {
    history,
    addToHistory,
    deleteFromHistory,
    togglePin,
    updateLabel,
    updateHistoryItem,
  } = useHistoryV2();

  const genHook = useGeneration();
  const {
    results: genResults,
    generating: genGenerating,
    error: genError,
    removingBgIndex: genRemovingBgIndex,
  } = genHook;

  // Strip Stripe session_id / topup params from URL after checkout redirect
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("session_id") || url.searchParams.has("topup")) {
      const isTopup = url.searchParams.has("topup");
      url.searchParams.delete("session_id");
      url.searchParams.delete("topup");
      window.history.replaceState({}, "", url.pathname);
      if (isTopup) {
        toast.success("Credits added to your account!");
      } else {
        toast.success("Welcome! Your plan is now active.");
      }
      refreshUsage();
    }
  }, [refreshUsage]);

  // Apply saved default settings on initial mount
  useEffect(() => {
    const saved = loadSavedSettings();
    dispatch({ type: "SET_BATCH_SIZE", payload: saved.defaultBatch });
    dispatch({ type: "SET_STYLE_PRESET", payload: saved.defaultStyle });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Track which node is currently generating
  const generatingNodeIdRef = useRef<string | null>(null);

  // Map client tree node IDs → server generation IDs (for cross-device sync)
  const nodeToServerIdRef = useRef<Map<string, string>>(new Map());

  // Sync genResults → tree node results
  useEffect(() => {
    const nodeId = generatingNodeIdRef.current;
    if (nodeId) {
      dispatch({
        type: "TREE_SET_NODE_RESULTS",
        payload: { nodeId, results: genResults },
      });
    }
    // Also keep flat results in sync for compat
    dispatch({ type: "SET_RESULTS", payload: genResults });
  }, [genResults, dispatch]);

  useEffect(() => {
    const nodeId = generatingNodeIdRef.current;
    if (nodeId) {
      dispatch({
        type: "TREE_UPDATE_NODE",
        payload: { id: nodeId, updates: { generating: genGenerating } },
      });
    }
    dispatch({ type: "SET_GENERATING", payload: genGenerating });
  }, [genGenerating, dispatch]);

  useEffect(() => {
    const nodeId = generatingNodeIdRef.current;
    if (nodeId && genError) {
      dispatch({
        type: "TREE_UPDATE_NODE",
        payload: { id: nodeId, updates: { error: genError } },
      });
    }
    dispatch({ type: "SET_ERROR", payload: genError });
  }, [genError, dispatch]);

  useEffect(() => {
    dispatch({ type: "SET_REMOVING_BG_INDEX", payload: genRemovingBgIndex });
  }, [genRemovingBgIndex, dispatch]);

  const handleGenerate = useCallback(async () => {
    dispatch({ type: "SET_SHOW_PREVIEW", payload: false });

    // ── Upscale flow (staged from composer) ──
    if (state.pendingUpscale && state.branchFrom) {
      const resolution = state.pendingUpscale;
      const { nodeId: parentNodeId, resultIndex: parentResIdx } = state.branchFrom;
      const parentNode = state.tree.find((n) => n.id === parentNodeId);
      const sourceResult = parentNode?.results[parentResIdx];
      if (!sourceResult?.imageUrl) return;

      dispatch({ type: "SET_BRANCH_FROM", payload: null });
      dispatch({ type: "SET_PENDING_UPSCALE", payload: null });

      // Create child tree node
      const childNodeId = crypto.randomUUID();
      const childNode: TreeNode = {
        id: childNodeId,
        parentId: parentNodeId,
        parentResultIndex: parentResIdx,
        input: {
          prompt: `Upscale to ${resolution}`,
          sourceImageUrl: sourceResult.imageUrl,
          mode: "remix",
          batchSize: 1,
        },
        results: [{ status: "processing" as const }],
        createdAt: Date.now(),
        generating: true,
        error: null,
      };
      dispatch({ type: "TREE_ADD_NODE", payload: childNode });

      try {
        const res = await fetch("/api/upscale", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageUrl: sourceResult.imageUrl,
            prompt: "",
            resolution,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Upscale failed");

        const upscaled = data.result as GenerationResult;
        dispatch({
          type: "TREE_UPDATE_NODE",
          payload: {
            id: childNodeId,
            updates: {
              generating: false,
              results: [{ ...upscaled, resolution }],
            },
          },
        });

        // Persist to history
        const historyId = state.activeHistoryId;
        if (historyId) {
          const updatedTree = [...state.tree, {
            ...childNode,
            generating: false,
            results: [{ ...upscaled, resolution }],
          }];
          const treeSnapshots = treeToSnapshots(updatedTree);
          const leafResults = collectLeafHistoryResults(updatedTree);
          updateHistoryItem(historyId, (prev) => ({
            ...prev,
            results: leafResults.length > 0 ? leafResults : prev.results,
            tree: treeSnapshots,
          }));
        }

        refreshUsage();
      } catch (err) {
        const message = err instanceof Error ? err.message : "Upscale failed";
        dispatch({
          type: "TREE_UPDATE_NODE",
          payload: {
            id: childNodeId,
            updates: {
              generating: false,
              results: [{ status: "failed" as const }],
              error: message,
            },
          },
        });
        toast.error(message);
      }

      dispatch({ type: "SET_INPUT_TEXT", payload: "" });
      return;
    }

    // ── Regular generation flow ──

    // Determine parent context for the tree node
    let parentId: string | null = null;
    let parentResultIndex: number | null = null;
    let sourceImageUrl: string | undefined;

    if (state.branchFrom) {
      // Branching from a specific result
      parentId = state.branchFrom.nodeId;
      parentResultIndex = state.branchFrom.resultIndex;
      const parentNode = state.tree.find((n) => n.id === state.branchFrom!.nodeId);
      sourceImageUrl = parentNode?.results[state.branchFrom.resultIndex]?.imageUrl;
      dispatch({ type: "SET_BRANCH_FROM", payload: null });
    } else if (state.tree.length > 0 && state.attachedImage) {
      // User re-attached the same source image (e.g. another seasonal theme from the original).
      // Parent this to the first root that used the same source, keeping the tree connected.
      const roots = state.tree.filter((n) => n.parentId === null);
      const matchingRoot = roots.find(
        (r) => r.input.sourceImageUrl === state.attachedImage!.url
      );
      if (matchingRoot) {
        parentId = matchingRoot.id;
        parentResultIndex = null;
      }
    } else if (state.tree.length > 0 && state.activeNodeId) {
      // Refining from the active node's first succeeded result
      const activeNode = state.tree.find((n) => n.id === state.activeNodeId);
      const firstSucceeded = activeNode?.results.find(
        (r) => r.status === "succeeded" && r.imageUrl
      );
      if (firstSucceeded?.imageUrl && state.inputText.trim()) {
        parentId = state.activeNodeId;
        parentResultIndex = activeNode!.results.indexOf(firstSucceeded);
        sourceImageUrl = firstSucceeded.imageUrl;
      }
    }

    const params = inferGenerateParams(state);

    // Override imageUrl if we have a tree source
    if (sourceImageUrl && !state.attachedImage) {
      params.mode = "remix";
      params.imageUrl = sourceImageUrl;
    }

    // Create a tree node
    const nodeId = crypto.randomUUID();
    const newNode: TreeNode = {
      id: nodeId,
      parentId,
      parentResultIndex,
      input: {
        prompt: params.prompt || state.inputText || undefined,
        sourceImageUrl: params.imageUrl,
        theme: params.mode === "liveops" ? (params.theme as TreeNode["input"]["theme"]) : undefined,
        mode: params.mode,
        batchSize: params.batchSize,
      },
      results: Array.from({ length: params.batchSize }, () => ({
        status: "processing" as const,
      })),
      createdAt: Date.now(),
      generating: true,
      error: null,
    };

    dispatch({ type: "TREE_ADD_NODE", payload: newNode });
    generatingNodeIdRef.current = nodeId;

    // Eagerly persist the tree so it survives a page refresh mid-generation
    const earlyTree = [...state.tree, newNode];
    const earlySnapshots = treeToSnapshots(earlyTree);
    const earlyHistoryId = state.activeHistoryId || crypto.randomUUID();
    if (state.activeHistoryId) {
      updateHistoryItem(state.activeHistoryId, (prev) => ({
        ...prev,
        tree: earlySnapshots,
      }));
    } else {
      const earlyItem: HistoryItem = {
        id: earlyHistoryId,
        createdAt: Date.now(),
        mode: params.mode,
        tool: "icons",
        input: {
          batchSize: params.batchSize,
          resolution: "1K",
          prompt: params.prompt || state.inputText || undefined,
          sourceImageUrl: params.imageUrl,
          theme: params.mode === "liveops" ? (params.theme as HistoryItem["input"]["theme"]) : undefined,
          appName: params.appName,
          appDescription: params.appDescription,
          genre: params.genre,
        },
        results: [],
        label: params.prompt?.slice(0, 50) || params.appName || "Generating...",
        pinned: false,
        tree: earlySnapshots,
      };
      addToHistory(earlyItem);
      dispatch({ type: "SET_ACTIVE_HISTORY_ID", payload: earlyHistoryId });
    }

    // Resolve parent's server generation ID for the API
    if (parentId) {
      const serverParentId = nodeToServerIdRef.current.get(parentId);
      if (serverParentId) {
        params.parentGenerationId = serverParentId;
        params.parentResultIndex = parentResultIndex ?? undefined;
      }
    }

    const genResult = await genHook.generate(params);

    if (!genResult || "error" in genResult) {
      const errorCode = genResult && "code" in genResult ? genResult.code : undefined;
      const isCreditsError = errorCode === "INSUFFICIENT_CREDITS";

      if (isCreditsError) {
        // Credits error: remove the tree node entirely (nothing was generated)
        // and prompt the user to upgrade
        dispatch({ type: "TREE_REMOVE_NODE", payload: nodeId });
        setHeaderUsageOutOfCredits(true);
        setHeaderUsageOpen(true);
      } else {
        // Other errors: mark the tree node as failed with retry
        dispatch({
          type: "TREE_UPDATE_NODE",
          payload: {
            id: nodeId,
            updates: {
              generating: false,
              results: Array.from({ length: params.batchSize }, () => ({
                status: "failed" as const,
              })),
            },
          },
        });
      }

      generatingNodeIdRef.current = null;
      return;
    }

    const { results, generationId: serverGenId } = genResult;

    // Map this client node ID → server generation ID
    if (serverGenId) {
      nodeToServerIdRef.current.set(nodeId, serverGenId);
    }

    // For root generations (no parent), update the history item ID to match the
    // server generation ID so cross-device sync and server-side deletion work.
    let finalHistoryId = state.activeHistoryId || earlyHistoryId;
    if (!parentId && serverGenId && finalHistoryId !== serverGenId) {
      // Replace the early history item (client UUID) with server ID
      deleteFromHistory(finalHistoryId);
      finalHistoryId = serverGenId;
      dispatch({ type: "SET_ACTIVE_HISTORY_ID", payload: serverGenId });
    }

    // Mark node as done generating
    dispatch({
      type: "TREE_UPDATE_NODE",
      payload: { id: nodeId, updates: { generating: false, results } },
    });
    generatingNodeIdRef.current = null;

    // Save to history
    const succeeded = results.filter(
      (r) => r.status === "succeeded" && r.imageUrl
    );
    if (succeeded.length === 0) return;

    const historyResults: HistoryResult[] = await Promise.all(
      succeeded.map(async (r) => {
        let thumb: string | undefined;
        try {
          thumb = await generateThumbnail(r.imageUrl!);
        } catch {
          // skip
        }
        return {
          imageUrl: r.imageUrl!,
          thumbnailDataUrl: thumb,
          resolution: "1K" as Resolution,
        };
      })
    );

    // Collect full tree for persistence
    const updatedTree = state.tree.concat([{
      ...newNode,
      results,
      generating: false,
    }]);
    const treeSnapshots = treeToSnapshots(updatedTree);
    const leafResults = collectLeafHistoryResults(updatedTree);

    const newItem: HistoryItem = {
      id: finalHistoryId,
      createdAt: history.find((h) => h.id === finalHistoryId)?.createdAt || Date.now(),
      mode: params.mode,
      tool: "icons",
      input: {
        batchSize: params.batchSize,
        resolution: "1K",
        prompt: params.prompt || state.inputText || undefined,
        sourceImageUrl: params.imageUrl,
        theme: params.mode === "liveops" ? (params.theme as HistoryItem["input"]["theme"]) : undefined,
        appName: params.appName,
        appDescription: params.appDescription,
        genre: params.genre,
        stylePreferences: params.stylePreferences,
        brandColors: state.brandColors.length > 0 ? state.brandColors : undefined,
        referenceImages:
          state.referenceImages.length > 0
            ? state.referenceImages.map((r) => r.url)
            : undefined,
      },
      results: leafResults.length > 0 ? leafResults : historyResults,
      label: "",
      pinned: false,
      tree: treeSnapshots,
    };
    newItem.label = generateItemLabel(newItem);

    // If we remapped the ID (root gen → server ID), add as new item; otherwise update
    if (history.find((h) => h.id === finalHistoryId)) {
      updateHistoryItem(finalHistoryId, () => newItem);
    } else {
      addToHistory(newItem);
    }

    // Clear input after successful generation
    dispatch({ type: "SET_INPUT_TEXT", payload: "" });

    // Refresh credit display
    refreshUsage();
  }, [state, history, genHook, addToHistory, deleteFromHistory, updateHistoryItem, dispatch, refreshUsage]);

  const handleUpscale = useCallback(
    (nodeId: string, resultIndex: number, resolution: Resolution) => {
      const node = state.tree.find((n) => n.id === nodeId);
      const result = node?.results[resultIndex];
      if (!result?.imageUrl) return;

      // Stage the upscale in the composer — user confirms with Send
      dispatch({ type: "CLEAR_ATTACHMENT" });
      dispatch({
        type: "SET_BRANCH_FROM",
        payload: { nodeId, resultIndex, thumbUrl: result.imageUrl },
      });
      dispatch({ type: "SET_PENDING_UPSCALE", payload: resolution });
      dispatch({ type: "SET_INPUT_TEXT", payload: `Upscale to ${resolution}` });
    },
    [state.tree, dispatch]
  );

  const handleRetry = useCallback(
    (nodeId: string, resultIndex: number) => {
      const params = inferGenerateParams(state);
      genHook.retrySingle(resultIndex, params);
    },
    [state, genHook]
  );

  const handleDownloadAll = useCallback(async (nodeId: string) => {
    const node = state.tree.find((n) => n.id === nodeId);
    if (!node) return;
    const images = node.results
      .filter((r) => r.imageUrl)
      .map((r, i) => ({ imageUrl: r.imageUrl!, index: i }));
    if (images.length === 0) return;

    const id = toast.loading("Preparing download...");
    try {
      await downloadAllAsZip(images);
      toast.success("Download started", { id });
    } catch {
      toast.error("Download failed", {
        id,
        description: "Couldn't fetch one or more images",
      });
    }
  }, [state.tree]);

  const handleExportSizes = useCallback(
    async (nodeId: string, resultIndex: number, packId: string) => {
      const node = state.tree.find((n) => n.id === nodeId);
      const result = node?.results[resultIndex];
      if (!result?.imageUrl) return;

      const pack = EXPORT_PACKS.find((p) => p.id === packId);
      const label = pack?.label || packId;
      const id = toast.loading(`Exporting ${label} icon pack...`);
      try {
        await exportPack(
          result.imageUrl,
          packId,
          state.attachedAppData?.name || undefined
        );
        toast.success(`${label} icon pack downloaded`, { id });
      } catch {
        toast.error("Export failed", {
          id,
          description: "Couldn't load the image. Check your connection.",
        });
      }
    },
    [state.tree, state.attachedAppData]
  );

  const handleSelectHistory = useCallback(
    (id: string) => {
      const item = history.find((h) => h.id === id);
      if (!item) return;

      dispatch({ type: "SET_ACTIVE_HISTORY_ID", payload: id });
      dispatch({ type: "SET_SHOW_PREVIEW", payload: false });
      dispatch({
        type: "SET_INPUT_TEXT",
        payload: item.input.prompt || "",
      });

      // Restore attached image
      if (item.input.sourceImageUrl) {
        dispatch({
          type: "ATTACH_IMAGE",
          payload: { url: item.input.sourceImageUrl, source: "appstore" },
        });
      } else {
        dispatch({ type: "CLEAR_ATTACHMENT" });
      }

      // Restore options
      dispatch({
        type: "SET_BATCH_SIZE",
        payload: item.input.batchSize,
      });
      dispatch({
        type: "SET_BRAND_COLORS",
        payload: item.input.brandColors || [],
      });
      dispatch({
        type: "SET_REFERENCE_IMAGES",
        payload: item.input.referenceImages
          ? item.input.referenceImages.map((url) => ({ url }))
          : [],
      });
      dispatch({
        type: "SET_SEASONAL_THEME",
        payload: item.input.theme || null,
      });

      // Load tree (converts legacy items automatically)
      const treeNodes = historyItemToTree(item);
      dispatch({ type: "TREE_LOAD", payload: treeNodes });

      // Populate node→server ID mapping (server-reconstructed trees use server IDs already)
      nodeToServerIdRef.current.clear();
      for (const node of treeNodes) {
        nodeToServerIdRef.current.set(node.id, node.id);
      }

      // Also keep flat results in sync for compat
      genHook.loadResults(
        item.results.map((r) => ({
          imageUrl: r.imageUrl,
          status: "succeeded" as const,
          resolution: r.resolution,
        }))
      );
    },
    [history, genHook, dispatch]
  );

  const handleCancel = useCallback(() => {
    genHook.cancel();
    dispatch({ type: "CANCEL_GENERATION" });
    toast("Generation cancelled");
  }, [genHook, dispatch]);

  // ── Remove Background ──
  const [removingBgNodeId, setRemovingBgNodeId] = useState<string | null>(null);
  const [removingBgResultIndex, setRemovingBgResultIndex] = useState<number | null>(null);

  const handleRemoveBg = useCallback(
    async (nodeId: string, resultIndex: number) => {
      const node = state.tree.find((n) => n.id === nodeId);
      const result = node?.results[resultIndex];
      if (!result?.imageUrl) return;

      setRemovingBgNodeId(nodeId);
      setRemovingBgResultIndex(resultIndex);

      try {
        const res = await fetch("/api/remove-bg", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageUrl: result.imageUrl }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Background removal failed");

        // Update the tree node result with the new bg-removed image URL
        const updatedResults = node!.results.map((r, i) =>
          i === resultIndex ? { ...r, imageUrl: data.imageUrl as string } : r
        );
        dispatch({
          type: "TREE_UPDATE_NODE",
          payload: { id: nodeId, updates: { results: updatedResults } },
        });

        // Persist updated tree to history
        const historyId = state.activeHistoryId;
        if (historyId) {
          const updatedTree = state.tree.map((n) =>
            n.id === nodeId ? { ...n, results: updatedResults } : n
          );
          const treeSnapshots = treeToSnapshots(updatedTree);
          const leafResults = collectLeafHistoryResults(updatedTree);
          updateHistoryItem(historyId, (prev) => ({
            ...prev,
            results: leafResults.length > 0 ? leafResults : prev.results,
            tree: treeSnapshots,
          }));
        }

        toast.success("Background removed");
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to remove background";
        toast.error(message);
      } finally {
        setRemovingBgNodeId(null);
        setRemovingBgResultIndex(null);
      }
    },
    [state.tree, state.activeHistoryId, dispatch, updateHistoryItem]
  );

  const handleUseAsSource = useCallback(
    (nodeId: string, resultIndex: number, thumbUrl: string) => {
      dispatch({ type: "CLEAR_ATTACHMENT" });
      dispatch({
        type: "SET_BRANCH_FROM",
        payload: { nodeId, resultIndex, thumbUrl },
      });
    },
    [dispatch]
  );

  const handleNewGeneration = useCallback(() => {
    dispatch({ type: "NEW_SESSION" });
    // Apply saved default settings to the fresh session
    const saved = loadSavedSettings();
    dispatch({ type: "SET_BATCH_SIZE", payload: saved.defaultBatch });
    dispatch({ type: "SET_STYLE_PRESET", payload: saved.defaultStyle });
    generatingNodeIdRef.current = null;
    nodeToServerIdRef.current.clear();
    genHook.loadResults([]);
  }, [dispatch, genHook]);

  const handleQuickAction = useCallback(
    (action: string) => {
      if (action === "create") {
        dispatch({
          type: "SET_INPUT_TEXT",
          payload: "A fitness tracking app called FitTrack",
        });
      } else if (action === "appstore") {
        window.dispatchEvent(new CustomEvent("aso-kitchen:open-url-input"));
      } else if (action === "remix") {
        window.dispatchEvent(new CustomEvent("aso-kitchen:open-file-picker"));
      } else if (action === "seasonal") {
        dispatch({ type: "SET_SEASONAL_THEME", payload: "holiday" });
      }
    },
    [dispatch]
  );

  const handleDeleteSession = useCallback(
    (id: string) => {
      deleteFromHistory(id);
      // If the deleted session is the one on screen, clear workspace
      if (state.activeHistoryId === id) {
        dispatch({ type: "NEW_SESSION" });
        // Apply saved default settings to the fresh session
        const saved = loadSavedSettings();
        dispatch({ type: "SET_BATCH_SIZE", payload: saved.defaultBatch });
        dispatch({ type: "SET_STYLE_PRESET", payload: saved.defaultStyle });
        generatingNodeIdRef.current = null;
        nodeToServerIdRef.current.clear();
        genHook.loadResults([]);
      }
    },
    [state.activeHistoryId, deleteFromHistory, dispatch, genHook]
  );

  // Keyboard shortcuts
  const handleGenerateRef = useRef(handleGenerate);
  useEffect(() => {
    handleGenerateRef.current = handleGenerate;
  });

  const handleCancelRef = useRef(handleCancel);
  useEffect(() => {
    handleCancelRef.current = handleCancel;
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key === "n") {
        e.preventDefault();
        if (!state.generating) handleNewGeneration();
      }
      // Escape to cancel — only when generating and no dialog/popover is open
      if (e.key === "Escape" && state.generating) {
        const active = document.activeElement;
        const isInDialog =
          active?.closest("[role='dialog']") ||
          active?.closest("[data-radix-popper-content-wrapper]");
        if (!isInDialog) {
          e.preventDefault();
          handleCancelRef.current();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleNewGeneration, state.generating]);

  // Resume in-progress generations after page refresh
  const pendingCheckedRef = useRef(false);
  useEffect(() => {
    if (pendingCheckedRef.current) return;
    if (state.generating) return; // Already generating, don't interfere
    pendingCheckedRef.current = true;

    (async () => {
      try {
        const res = await fetch("/api/pending");
        if (!res.ok) return;
        const data = await res.json();
        if (!data.pending || data.pending.length === 0) return;

        // Process each pending generation
        for (const pending of data.pending) {
          const {
            generationId,
            mode,
            input,
            parentGenerationId,
            parentResultIndex,
            createdAt,
            results: pendingResults,
          } = pending as {
            generationId: string;
            mode: string;
            input: Record<string, unknown> | null;
            parentGenerationId: string | null;
            parentResultIndex: number | null;
            createdAt: number;
            results: { predictionId: string; status: string; resolution: string }[];
          };

          // Build GenerationResult array for polling
          const genResults: GenerationResult[] = pendingResults.map(
            (r: { predictionId: string; status: string; resolution: string }) => ({
              predictionId: r.predictionId,
              status: r.status as GenerationResult["status"],
              resolution: r.resolution as Resolution,
            })
          );

          // Build a tree node
          const nodeId = generationId; // Use server ID as node ID for consistency
          const newNode: TreeNode = {
            id: nodeId,
            parentId: parentGenerationId,
            parentResultIndex: parentResultIndex,
            input: {
              prompt: (input?.prompt as string) || undefined,
              sourceImageUrl: (input?.imageUrl as string) || undefined,
              mode: (mode as Mode) || "create",
              batchSize: (genResults.length as BatchSize) || 1,
            },
            results: genResults,
            createdAt,
            generating: true,
            error: null,
          };

          dispatch({ type: "TREE_ADD_NODE", payload: newNode });
          dispatch({ type: "SET_ACTIVE_HISTORY_ID", payload: parentGenerationId || generationId });
          nodeToServerIdRef.current.set(nodeId, generationId);
          generatingNodeIdRef.current = nodeId;

          // Resume polling — this runs async, results sync via the genResults→tree effect
          genHook.resumePolling(genResults).then(async (finalResults) => {
            // Mark node as done
            dispatch({
              type: "TREE_UPDATE_NODE",
              payload: { id: nodeId, updates: { generating: false, results: finalResults } },
            });
            generatingNodeIdRef.current = null;

            // Save to history
            const succeeded = finalResults.filter(
              (r) => r.status === "succeeded" && r.imageUrl
            );
            if (succeeded.length === 0) return;

            const historyResults: HistoryResult[] = await Promise.all(
              succeeded.map(async (r) => {
                let thumb: string | undefined;
                try {
                  thumb = await generateThumbnail(r.imageUrl!);
                } catch {
                  // skip
                }
                return {
                  imageUrl: r.imageUrl!,
                  thumbnailDataUrl: thumb,
                  resolution: (r.resolution || "1K") as Resolution,
                };
              })
            );

            const historyId = parentGenerationId || generationId;
            const existingItem = history.find((h) => h.id === historyId);

            if (existingItem) {
              // Update the existing tree snapshots
              const updatedTree = [...state.tree.filter((n) => n.id !== nodeId), {
                ...newNode,
                results: finalResults,
                generating: false,
              }];
              const treeSnapshots = treeToSnapshots(updatedTree);
              const leafResults = collectLeafHistoryResults(updatedTree);
              updateHistoryItem(historyId, (prev) => ({
                ...prev,
                results: leafResults.length > 0 ? leafResults : historyResults,
                tree: treeSnapshots,
              }));
            } else {
              const newItem: HistoryItem = {
                id: historyId,
                createdAt,
                mode: (mode as Mode) || "create",
                tool: "icons",
                input: {
                  batchSize: (genResults.length as BatchSize) || 1,
                  resolution: "1K",
                  prompt: (input?.prompt as string) || undefined,
                  sourceImageUrl: (input?.imageUrl as string) || undefined,
                },
                results: historyResults,
                label: (input?.prompt as string)?.slice(0, 50) || "Recovered generation",
                pinned: false,
                tree: treeToSnapshots([{ ...newNode, results: finalResults, generating: false }]),
              };
              addToHistory(newItem);
            }

            refreshUsage();
          });
        }
      } catch {
        // Best effort — don't block the app
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <SidebarProvider>
      <div className="flex h-screen w-full overflow-hidden">
        <AppSidebar
          history={history}
          activeId={state.activeHistoryId}
          generating={state.generating}
          onSelect={handleSelectHistory}
          onNewGeneration={handleNewGeneration}
          onDelete={handleDeleteSession}
          onTogglePin={togglePin}
          onRename={updateLabel}
        />

        <SidebarInset className="flex flex-col flex-1 min-w-0">
          {/* Header */}
          <div className="flex items-center gap-3 border-b border-border px-4 h-13 shrink-0">
            <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
            <span className="text-sm font-semibold text-foreground">
              {TOOL_LABELS[state.activeTool]}
            </span>
            <div className="ml-auto flex items-center gap-2">
              {(() => {
                if (usageLoading && usage === null) {
                  // Skeleton placeholder while usage data is loading
                  return (
                    <div className="flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1">
                      <span className="h-3 w-16 animate-pulse bg-muted rounded" />
                    </div>
                  );
                }
                const remaining = usage?.remaining ?? 0;
                const monthly = usage?.monthlyCredits ?? 1;
                const pct = remaining / monthly;
                const isWarning = pct > 0 && pct < 0.3;
                const isCritical = pct > 0 && pct < 0.1;
                const isEmpty = remaining <= 0;
                return (
                  <button
                    onClick={() => setHeaderUsageOpen(true)}
                    className={`flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-1 text-xs hover:bg-accent/50 transition-colors ${
                      isEmpty
                        ? "border-red-500/50 text-red-500"
                        : isCritical
                        ? "border-red-500/30 text-red-400"
                        : isWarning
                        ? "border-amber-500/30 text-amber-400"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span className={isEmpty || isCritical ? "text-red-500" : isWarning ? "text-amber-500" : "text-primary"}>✦</span>
                    {isEmpty ? "0 credits" : `${remaining} credits`}
                  </button>
                );
              })()}
              <UserMenu />
            </div>
          </div>
          <UsageDialog
            open={headerUsageOpen}
            onOpenChange={(open) => {
              setHeaderUsageOpen(open);
              if (!open) setHeaderUsageOutOfCredits(false);
            }}
            outOfCredits={headerUsageOutOfCredits}
          />

          <Workspace
            onGenerate={handleGenerate}
            onCancel={handleCancel}
            onUpscale={handleUpscale}
            onRetry={handleRetry}
            onRemoveBg={handleRemoveBg}
            onExportSizes={handleExportSizes}
            onUseAsSource={handleUseAsSource}
            onDownloadAll={handleDownloadAll}
            onQuickAction={handleQuickAction}
            onSelectHistory={handleSelectHistory}
            recentHistory={history.slice(0, 6)}
            removingBgNodeId={removingBgNodeId}
            removingBgIndex={removingBgResultIndex}
          />
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}

export function ASOKitchen() {
  return (
    <WorkspaceProvider>
      <UsageProvider>
        <ASOKitchenInner />
      </UsageProvider>
    </WorkspaceProvider>
  );
}
