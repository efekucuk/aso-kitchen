"use client";

import { useState, useCallback } from "react";
import { getFriendlyError } from "@/lib/errors";
import type {
  GenerationResult,
  GenerateParams,
  Resolution,
} from "@/lib/types";

export function useGeneration() {
  const [results, setResults] = useState<GenerationResult[]>([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removingBgIndex, setRemovingBgIndex] = useState<number | null>(null);

  const pollIncomplete = useCallback((initial: GenerationResult[]) => {
    const updated = [...initial];
    const polling = initial
      .map((r, i) => ({ ...r, index: i }))
      .filter((r) => r.predictionId && r.status !== "succeeded");

    for (const item of polling) {
      (async () => {
        for (let attempt = 0; attempt < 60; attempt++) {
          await new Promise((r) => setTimeout(r, 2000));
          try {
            const res = await fetch(`/api/poll/${item.predictionId}`);
            const data = await res.json();
            if (data.status === "succeeded" || data.status === "failed") {
              updated[item.index] = data;
              setResults([...updated]);
              return;
            }
          } catch {
            break;
          }
        }
      })();
    }
  }, []);

  const generate = useCallback(
    async (params: GenerateParams) => {
      setGenerating(true);
      setError(null);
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
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(getFriendlyError(data));
        }

        setResults(data.results);
        pollIncomplete(data.results);
        return data.results as GenerationResult[];
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Something went wrong";
        setError(message);
        setResults([]);
        return null;
      } finally {
        setGenerating(false);
      }
    },
    [pollIncomplete]
  );

  const retrySingle = useCallback(
    async (index: number, params: GenerateParams) => {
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
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Retry failed");

        const result = data.results[0] as GenerationResult;
        setResults((prev) =>
          prev.map((r, i) => (i === index ? result : r))
        );

        // Poll if still processing
        if (result.predictionId && result.status !== "succeeded") {
          (async () => {
            for (let attempt = 0; attempt < 60; attempt++) {
              await new Promise((r) => setTimeout(r, 2000));
              try {
                const pollRes = await fetch(
                  `/api/poll/${result.predictionId}`
                );
                const pollData = await pollRes.json();
                if (
                  pollData.status === "succeeded" ||
                  pollData.status === "failed"
                ) {
                  setResults((prev) =>
                    prev.map((r, i) => (i === index ? pollData : r))
                  );
                  return;
                }
              } catch {
                break;
              }
            }
          })();
        }

        return result;
      } catch {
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
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Refine failed");

        const result = data.results[0] as GenerationResult;
        setResults((prev) =>
          prev.map((r, i) => (i === index ? result : r))
        );

        // Poll if still processing
        if (result.predictionId && result.status !== "succeeded") {
          (async () => {
            for (let attempt = 0; attempt < 60; attempt++) {
              await new Promise((r) => setTimeout(r, 2000));
              try {
                const pollRes = await fetch(
                  `/api/poll/${result.predictionId}`
                );
                const pollData = await pollRes.json();
                if (
                  pollData.status === "succeeded" ||
                  pollData.status === "failed"
                ) {
                  setResults((prev) =>
                    prev.map((r, i) => (i === index ? pollData : r))
                  );
                  return;
                }
              } catch {
                break;
              }
            }
          })();
        }

        return result;
      } catch {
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

  const removeBg = useCallback(async (index: number) => {
    setRemovingBgIndex(index);

    let imageUrl: string | undefined;
    setResults((prev) => {
      imageUrl = prev[index]?.imageUrl;
      return prev;
    });

    if (!imageUrl) {
      setRemovingBgIndex(null);
      return null;
    }

    try {
      const res = await fetch("/api/remove-bg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Background removal failed");

      setResults((prev) =>
        prev.map((r, i) =>
          i === index ? { ...r, imageUrl: data.imageUrl } : r
        )
      );
      return data.imageUrl as string;
    } catch {
      return null;
    } finally {
      setRemovingBgIndex(null);
    }
  }, []);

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

        const data = await res.json();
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

  return {
    results,
    generating,
    error,
    removingBgIndex,
    generate,
    retrySingle,
    refineSingle,
    removeBg,
    upscale,
    loadResults,
  };
}
