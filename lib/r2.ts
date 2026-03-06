import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const s3 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT!,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

const BUCKET = process.env.R2_BUCKET_NAME || "aso-kitchen";
const PUBLIC_URL = process.env.R2_PUBLIC_URL || "";

/**
 * Generate an R2 object key for a generation result.
 */
function generateKey(
  userId: string,
  generationId: string,
  index: number,
  extension: string = "png"
): string {
  return `generations/${userId}/${generationId}/${index}.${extension}`;
}

/**
 * Extract the R2 object key from a stored value.
 * Handles both legacy full public URLs and raw keys.
 */
export function extractR2Key(value: string): string | null {
  if (!value) return null;

  // Already a raw key (starts with "generations/")
  if (value.startsWith("generations/")) return value;

  // Legacy full public URL: https://pub-xxx.r2.dev/generations/...
  if (PUBLIC_URL && value.startsWith(PUBLIC_URL)) {
    return value.slice(PUBLIC_URL.length + 1); // +1 for the /
  }

  // Presigned URL from R2 endpoint: https://<account>.r2.cloudflarestorage.com/<bucket>/generations/...
  if (value.includes(".r2.cloudflarestorage.com") || value.includes(".r2.dev")) {
    try {
      const parsed = new URL(value);
      // pathname: /<bucket>/generations/userId/genId/0.png
      const path = parsed.pathname;
      const bucketPrefix = `/${BUCKET}/`;
      if (path.startsWith(bucketPrefix)) {
        return path.slice(bucketPrefix.length);
      }
      // Fallback: find "generations/" in the path
      const genIdx = path.indexOf("generations/");
      if (genIdx !== -1) {
        return path.slice(genIdx);
      }
    } catch {
      // Not a valid URL
    }
  }

  // Last resort: any URL containing /generations/ path
  try {
    const parsed = new URL(value);
    const genIdx = parsed.pathname.indexOf("generations/");
    if (genIdx !== -1) {
      return parsed.pathname.slice(genIdx);
    }
  } catch {
    // Not a valid URL
  }

  return null;
}

// In-memory cache for presigned URLs to avoid re-signing the same keys
const presignedUrlCache = new Map<string, { url: string; expiry: number }>();

/**
 * Generate a presigned GET URL for an R2 object.
 * Accepts either a raw key or a legacy public URL.
 * Results are cached in memory to avoid redundant signing on repeated loads.
 */
export async function getPresignedUrl(
  keyOrUrl: string,
  expiresIn: number = 3600
): Promise<string> {
  const key = extractR2Key(keyOrUrl);
  if (!key) return keyOrUrl; // Not an R2 URL, return as-is (e.g. Replicate CDN)

  // Prefer public URL if configured — avoids CORS issues with presigned URLs
  if (PUBLIC_URL) {
    return `${PUBLIC_URL}/${key}`;
  }

  // Fallback to presigned URLs when no public URL is configured
  // Check cache — use 5-minute buffer before actual expiry
  const cached = presignedUrlCache.get(key);
  if (cached && cached.expiry > Date.now()) {
    return cached.url;
  }

  const command = new GetObjectCommand({
    Bucket: BUCKET,
    Key: key,
  });

  const signedUrl = await getSignedUrl(s3, command, { expiresIn });

  // Cache with expiry = expiresIn minus 5-minute buffer
  presignedUrlCache.set(key, {
    url: signedUrl,
    expiry: Date.now() + (expiresIn - 300) * 1000,
  });

  return signedUrl;
}

/**
 * Batch-sign multiple R2 keys/URLs. Non-R2 URLs pass through unchanged.
 */
export async function getPresignedUrls(
  keysOrUrls: string[],
  expiresIn: number = 3600
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const signingPromises: Promise<void>[] = [];

  for (const keyOrUrl of keysOrUrls) {
    const r2Key = extractR2Key(keyOrUrl);
    if (!r2Key) {
      // Not an R2 URL — pass through unchanged
      result.set(keyOrUrl, keyOrUrl);
      continue;
    }

    signingPromises.push(
      getPresignedUrl(keyOrUrl, expiresIn).then((signed) => {
        result.set(keyOrUrl, signed);
      })
    );
  }

  await Promise.all(signingPromises);
  return result;
}

/**
 * Upload an image from a URL to R2. Fetches the image, then puts it in R2.
 * Returns the R2 object key (not a public URL).
 */
export async function uploadImageFromUrl(
  imageUrl: string,
  userId: string,
  generationId: string,
  index: number
): Promise<string> {
  // Fetch the image
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch image from ${imageUrl}: ${response.status}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const contentType = response.headers.get("content-type") || "image/png";
  const extension = contentType.includes("png") ? "png" : "jpg";
  const key = generateKey(userId, generationId, index, extension);

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      CacheControl: "private, max-age=31536000, immutable",
    })
  );

  return key;
}

/**
 * Delete an image from R2. Accepts either a raw key or a legacy public URL.
 */
export async function deleteImage(keyOrUrl: string): Promise<void> {
  const key = extractR2Key(keyOrUrl) || keyOrUrl;
  await s3.send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: key,
    })
  );
}

/**
 * Upload a raw buffer to R2. Returns the R2 object key (not a public URL).
 */
export async function uploadBuffer(
  buffer: Buffer,
  key: string,
  contentType: string = "image/png"
): Promise<string> {
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      CacheControl: "private, max-age=31536000, immutable",
    })
  );

  return key;
}
