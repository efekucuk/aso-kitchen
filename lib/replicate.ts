const REPLICATE_API_URL =
  "https://api.replicate.com/v1/models/google/nano-banana-2/predictions";

async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 2,
  delayMs: number = 1000
): Promise<T> {
  let lastError: Error | undefined;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      // Don't retry on client errors (4xx)
      if (lastError.message.includes("400") || lastError.message.includes("401") || lastError.message.includes("403") || lastError.message.includes("422")) {
        throw lastError;
      }
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, delayMs * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError!;
}

export interface ReplicateMetrics {
  started_at?: string;
  completed_at?: string;
  predict_time?: number;
}

export interface PredictionResult {
  imageUrl?: string;
  predictionId?: string;
  status: "succeeded" | "processing" | "starting" | "failed";
  error?: string;
  metrics?: ReplicateMetrics;
}

export async function createPrediction(
  prompt: string,
  imageUrls?: string[],
  resolution: string = "1K"
): Promise<PredictionResult> {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) {
    throw new Error("REPLICATE_API_TOKEN is not set");
  }

  const input: Record<string, unknown> = {
    prompt,
    aspect_ratio: "1:1",
    output_format: "png",
    resolution,
  };

  if (imageUrls && imageUrls.length > 0) {
    input.image_input = imageUrls;
  }

  return withRetry(async () => {
    const response = await fetch(REPLICATE_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Prefer: "wait=60",
      },
      body: JSON.stringify({ input }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Replicate API error: ${response.status} - ${error}`);
    }

    const data = await response.json();

    if (data.status === "succeeded") {
      return {
        imageUrl: data.output,
        status: "succeeded" as const,
      };
    }

    if (data.status === "failed") {
      return {
        predictionId: data.id,
        status: "failed" as const,
        error: data.error || "Generation failed",
      };
    }

    return {
      predictionId: data.id,
      status: data.status,
    };
  });
}

export async function removeBackground(
  imageUrl: string
): Promise<string> {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) {
    throw new Error("REPLICATE_API_TOKEN is not set");
  }

  const response = await fetch(
    "https://api.replicate.com/v1/predictions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Prefer: "wait=60",
      },
      body: JSON.stringify({
        version: "95fcc2a26d3899cd6c2691c900465aaeff466285a65c14638cc5f36f34befaf1",
        input: {
          image: imageUrl,
        },
      }),
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Background removal error: ${response.status} - ${error}`);
  }

  const data = await response.json();

  if (data.status === "succeeded" && data.output) {
    return data.output;
  }

  // If not immediately done, poll for it
  if (data.id) {
    for (let attempt = 0; attempt < 7; attempt++) {
      await new Promise((r) => setTimeout(r, 2000));
      const pollRes = await fetch(
        `https://api.replicate.com/v1/predictions/${data.id}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const pollData = await pollRes.json();
      if (pollData.status === "succeeded" && pollData.output) {
        return pollData.output;
      }
      if (pollData.status === "failed") {
        throw new Error("Background removal failed");
      }
    }
  }

  throw new Error("Background removal timed out");
}

export async function pollPrediction(id: string): Promise<PredictionResult> {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) {
    throw new Error("REPLICATE_API_TOKEN is not set");
  }

  const response = await fetch(
    `https://api.replicate.com/v1/predictions/${id}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(`Replicate poll error: ${response.status}`);
  }

  const data = await response.json();

  const metrics: ReplicateMetrics | undefined = data.metrics
    ? {
        started_at: data.metrics.started_at,
        completed_at: data.metrics.completed_at,
        predict_time: data.metrics.predict_time,
      }
    : undefined;

  if (data.status === "succeeded") {
    return {
      imageUrl: data.output,
      status: "succeeded",
      metrics,
    };
  }

  if (data.status === "failed") {
    return { status: "failed", error: data.error || "Generation failed", metrics };
  }

  return {
    predictionId: data.id,
    status: data.status,
    metrics,
  };
}
