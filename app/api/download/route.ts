import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { extractR2Key } from "@/lib/r2";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";

const s3 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT!,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

const BUCKET = process.env.R2_BUCKET_NAME || "aso-kitchen";

const ALLOWED_HOSTS = new Set([
  "replicate.delivery",
  "pbxt.replicate.delivery",
]);

/**
 * Validate that a URL is safe to fetch (SSRF protection).
 * Only allows HTTPS URLs to known-safe hosts.
 */
function isAllowedDownloadUrl(url: string): boolean {
  try {
    const parsed = new URL(url);

    // Only allow HTTPS (block http:, file:, ftp:, etc.)
    if (parsed.protocol !== "https:") return false;

    if (ALLOWED_HOSTS.has(parsed.hostname)) return true;
    if (parsed.hostname.endsWith(".r2.cloudflarestorage.com")) return true;
    if (parsed.hostname.endsWith(".r2.dev")) return true;
    if (parsed.hostname.endsWith(".mzstatic.com")) return true;

    return false;
  } catch {
    return false;
  }
}

/**
 * Extract the userId from an R2 key.
 * Key format: "generations/{userId}/{generationId}/{index}.png"
 */
function extractUserIdFromR2Key(r2Key: string): string | null {
  const parts = r2Key.split("/");
  if (parts.length >= 2 && parts[0] === "generations") {
    return parts[1];
  }
  return null;
}

/**
 * Proxy download endpoint.
 * Fetches the image from R2 and returns it with Content-Disposition: attachment
 * to force a download instead of browser display.
 *
 * GET /api/download?url=<imageUrl>&name=<filename>
 */
export async function GET(request: NextRequest) {
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;

  const url = request.nextUrl.searchParams.get("url");
  const name = request.nextUrl.searchParams.get("name") || `aso-kitchen-${Date.now()}.png`;

  if (!url) {
    return NextResponse.json({ error: "url is required" }, { status: 400 });
  }

  try {
    // Try R2 direct fetch first (most images are R2 keys)
    const r2Key = extractR2Key(url);

    if (r2Key) {
      // IDOR check: verify the authenticated user owns this resource
      const keyUserId = extractUserIdFromR2Key(r2Key);
      if (keyUserId && keyUserId !== authResult.userId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const command = new GetObjectCommand({
        Bucket: BUCKET,
        Key: r2Key,
      });
      const obj = await s3.send(command);

      if (!obj.Body) {
        return NextResponse.json({ error: "Image not found" }, { status: 404 });
      }

      const bytes = await obj.Body.transformToByteArray();

      return new NextResponse(Buffer.from(bytes), {
        headers: {
          "Content-Type": obj.ContentType || "image/png",
          "Content-Disposition": `attachment; filename="${name}"`,
          "Cache-Control": "private, no-cache",
        },
      });
    }

    // Fallback: fetch from external URL (e.g. Replicate CDN)
    // SSRF protection: validate URL against allowlist
    if (!isAllowedDownloadUrl(url)) {
      return NextResponse.json(
        { error: "URL not allowed. Only approved image hosts are supported." },
        { status: 400 }
      );
    }

    // If the URL points to an R2 public URL with a generations path, verify ownership
    try {
      const parsed = new URL(url);
      if (parsed.hostname.endsWith(".r2.dev") || parsed.hostname.endsWith(".r2.cloudflarestorage.com")) {
        const pathKey = parsed.pathname.replace(/^\//, "");
        // Remove bucket prefix if present
        const generationsIndex = pathKey.indexOf("generations/");
        if (generationsIndex !== -1) {
          const r2Path = pathKey.slice(generationsIndex);
          const ownerUserId = extractUserIdFromR2Key(r2Path);
          if (ownerUserId && ownerUserId !== authResult.userId) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
          }
        }
      }
    } catch {
      // URL parsing already validated by isAllowedDownloadUrl, skip
    }

    const res = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return NextResponse.json({ error: "Failed to fetch image" }, { status: 502 });
    }

    const buffer = await res.arrayBuffer();
    const contentType = res.headers.get("content-type") || "image/png";

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "private, no-cache",
      },
    });
  } catch (error) {
    console.error("Download proxy error:", error);
    return NextResponse.json({ error: "Download failed" }, { status: 500 });
  }
}
