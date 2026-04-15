"use client";

import { useState, useCallback, useRef } from "react";
import { getFriendlyError } from "@/lib/errors";
import type {
  GenerationResult,
  GenerateParams,
  Resolution,
} from "@/lib/types";

/** Safely parse a fetch response as JSON, throwing a clear error if the response is HTML or non-JSON. */
async function safeJson<T = unknown>(res: Response): Promise<T> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      res.ok
        ? "Invalid response from server"
        : `Server error (${res.status})`
    );
  }
}

export function useGeneration() {
  const [results, setResults] = useState<GenerationResult[]>([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentGenerationId, setCurrentGenerationId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const cancel = useCallback(async () => {
    // Abort all in-flight fetches
    abortRef.current?.abort();
    abortRef.current = null;
    setGenerating(false);

    // Cancel on server side (refund credits for incomplete results)
    if (currentGenerationId) {
      try {
        await fetch("/api/generate/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ generationId: currentGenerationId }),
        });
      } catch {
        // Best effort
      }
    }
    setCurrentGenerationId(null);
  }, [currentGenerationId]);

  const pollIncomplete = useCallback(
    (initial: GenerationResult[], signal: AbortSignal): Promise<GenerationResult[]> => {
      const updated = [...initial];
      const polling = initial
        .map((r, i) => ({ ...r, index: i }))
        .filter((r) => r.predictionId && r.status !== "succeeded" && r.status !== "failed");

      if (polling.length === 0) return Promise.resolve(updated);

      const promises = polling.map((item) =>
        (async () => {
          let consecutiveErrors = 0;
          for (let attempt = 0; attempt < 60; attempt++) {
            if (signal.aborted) return;
            await new Promise((r) => setTimeout(r, 2000));
            if (signal.aborted) return;

            try {
              const res = await fetch(`/api/poll/${item.predictionId}`, {
                signal,
              });
              const data = await safeJson<GenerationResult>(res);
              consecutiveErrors = 0;
              if (data.status === "succeeded" || data.status === "failed") {
                updated[item.index] = data;
                setResults([...updated]);
                return;
              }
            } catch (err) {
              if (err instanceof DOMException && err.name === "AbortError") return;
              consecutiveErrors++;
              if (consecutiveErrors >= 3) {
                // 3 consecutive poll errors — mark as failed so UI doesn't stay stuck
                updated[item.index] = { status: "failed" as const };
                setResults([...updated]);
                return;
              }
              // Transient error — keep retrying
            }
          }
          // Exhausted all attempts — mark as failed
          updated[item.index] = { status: "failed" as const };
          setResults([...updated]);
        })()
      );

      return Promise.all(promises).then(() => updated);
    },
    []
  );

  const generate = useCallback(
    async (params: GenerateParams) => {
      // Cancel any existing generation first
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setGenerating(true);
      setError(null);
      setCurrentGenerationId(null);
      setResults(
        Array.from({ length: params.batchSize }, () => ({
          status: "processing" as const,
        }))
      );

      try {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
          signal: controller.signal,
        });

        const data = await safeJson<{ error?: string; code?: string; generationId?: string; results?: GenerationResult[] }>(res);
        if (!res.ok) {
          const message = getFriendlyError(data);
          setError(message);
          setResults([]);
          return { error: message, code: data.code as string | undefined };
        }

        if (data.generationId) {
          setCurrentGenerationId(data.generationId);
        }

        setResults(data.results!);
        pollIncomplete(data.results!, controller.signal);
        return {
          results: data.results!,
          generationId: data.generationId as string | undefined,
        };
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          // User canceled — not an error
          return undefined;
        }
        const message =
          err instanceof Error ? err.message : "Something went wrong";
        setError(message);
        setResults([]);
        return { error: message };
      } finally {
        setGenerating(false);
      }
    },
    [pollIncomplete]
  );

  const retrySingle = useCallback(
    async (index: number, params: GenerateParams) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setResults((prev) =>
        prev.map((r, i) =>
          i === index ? { status: "processing" as const } : r
        )
      );

      try {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...params, batchSize: 1 }),
          signal: controller.signal,
        });

        const data = await safeJson<{ error?: string; results: GenerationResult[] }>(res);
        if (!res.ok) throw new Error(data.error || "Retry failed");

        const result = data.results[0] as GenerationResult;
        setResults((prev) =>
          prev.map((r, i) => (i === index ? result : r))
        );

        // Poll if still processing
        if (result.predictionId && result.status !== "succeeded") {
          (async () => {
            let consecutiveErrors = 0;
            for (let attempt = 0; attempt < 60; attempt++) {
              if (controller.signal.aborted) return;
              await new Promise((r) => setTimeout(r, 2000));
              if (controller.signal.aborted) return;

              try {
                const pollRes = await fetch(
                  `/api/poll/${result.predictionId}`,
                  { signal: controller.signal }
                );
                const pollData = await safeJson<GenerationResult>(pollRes);
                consecutiveErrors = 0;
                if (
                  pollData.status === "succeeded" ||
                  pollData.status === "failed"
                ) {
                  setResults((prev) =>
                    prev.map((r, i) => (i === index ? pollData : r))
                  );
                  return;
                }
              } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
                consecutiveErrors++;
                if (consecutiveErrors >= 3) {
                  setResults((prev) =>
                    prev.map((r, i) => (i === index ? { status: "failed" as const } : r))
                  );
                  return;
                }
              }
            }
            // Exhausted attempts
            setResults((prev) =>
              prev.map((r, i) => (i === index ? { status: "failed" as const } : r))
            );
          })();
        }

        return result;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return null;
        setResults((prev) =>
          prev.map((r, i) =>
            i === index ? { status: "failed" as const } : r
          )
        );
        return null;
      }
    },
    []
  );

  const refineSingle = useCallback(
    async (index: number, params: GenerateParams) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setResults((prev) =>
        prev.map((r, i) =>
          i === index ? { status: "processing" as const } : r
        )
      );

      try {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...params, batchSize: 1 }),
          signal: controller.signal,
        });

        const data = await safeJson<{ error?: string; results: GenerationResult[] }>(res);
        if (!res.ok) throw new Error(data.error || "Refine failed");

        const result = data.results[0] as GenerationResult;
        setResults((prev) =>
          prev.map((r, i) => (i === index ? result : r))
        );

        // Poll if still processing
        if (result.predictionId && result.status !== "succeeded") {
          (async () => {
            let consecutiveErrors = 0;
            for (let attempt = 0; attempt < 60; attempt++) {
              if (controller.signal.aborted) return;
              await new Promise((r) => setTimeout(r, 2000));
              if (controller.signal.aborted) return;

              try {
                const pollRes = await fetch(
                  `/api/poll/${result.predictionId}`,
                  { signal: controller.signal }
                );
                const pollData = await safeJson<GenerationResult>(pollRes);
                consecutiveErrors = 0;
                if (
                  pollData.status === "succeeded" ||
                  pollData.status === "failed"
                ) {
                  setResults((prev) =>
                    prev.map((r, i) => (i === index ? pollData : r))
                  );
                  return;
                }
              } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
                consecutiveErrors++;
                if (consecutiveErrors >= 3) {
                  setResults((prev) =>
                    prev.map((r, i) => (i === index ? { status: "failed" as const } : r))
                  );
                  return;
                }
              }
            }
            // Exhausted attempts
            setResults((prev) =>
              prev.map((r, i) => (i === index ? { status: "failed" as const } : r))
            );
          })();
        }

        return result;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return null;
        setResults((prev) =>
          prev.map((r, i) =>
            i === index ? { status: "failed" as const } : r
          )
        );
        return null;
      }
    },
    []
  );

  const upscale = useCallback(
    async (
      imageUrl: string,
      prompt: string,
      resolution: Resolution,
      resultIndex: number
    ) => {
      setResults((prev) =>
        prev.map((r, i) =>
          i === resultIndex ? { ...r, status: "processing" as const } : r
        )
      );

      try {
        const res = await fetch("/api/upscale", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageUrl, prompt, resolution }),
        });

        const data = await safeJson<{ error?: string; result: GenerationResult }>(res);
        if (!res.ok) throw new Error(data.error || "Upscale failed");

        setResults((prev) =>
          prev.map((r, i) =>
            i === resultIndex ? { ...data.result, resolution } : r
          )
        );
        return data.result as GenerationResult;
      } catch {
        setResults((prev) =>
          prev.map((r, i) =>
            i === resultIndex
              ? { ...r, status: "succeeded" as const }
              : r
          )
        );
        return null;
      }
    },
    []
  );

  const loadResults = useCallback((loaded: GenerationResult[]) => {
    setResults(loaded);
    setError(null);
  }, []);

  const resumePolling = useCallback(
    async (pendingResults: GenerationResult[]): Promise<GenerationResult[]> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setGenerating(true);
      setError(null);
      setResults(pendingResults);

      try {
        const final = await pollIncomplete(pendingResults, controller.signal);
        return final;
      } finally {
        setGenerating(false);
      }
    },
    [pollIncomplete]
  );

  return {
    results,
    generating,
    error,
    generate,
    cancel,
    retrySingle,
    refineSingle,
    upscale,
    loadResults,
    resumePolling,
  };
}
