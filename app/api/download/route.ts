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
    const res = await fetch(url);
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
