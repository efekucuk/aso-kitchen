import { NextRequest, NextResponse } from "next/server";
import { isValidAppStoreUrl } from "@/lib/validation";
import { requireAuth, isAuthError } from "@/lib/api-auth";
import { checkLookupRateLimit } from "@/lib/rate-limit-redis";
import { apiError, ErrorCode } from "@/lib/errors";

export async function GET(request: NextRequest) {
  // --- Auth ---
  const authResult = await requireAuth();
  if (isAuthError(authResult)) return authResult;

  // --- Rate limit (20/min) ---
  const rl = await checkLookupRateLimit(authResult.userId);
  if (!rl.allowed) {
    return apiError(ErrorCode.RATE_LIMITED, "Too many lookup requests.", 429);
  }

  const { searchParams } = new URL(request.url);
  const url = searchParams.get("url");

  if (!url) {
    return apiError(ErrorCode.VALIDATION_ERROR, "URL parameter is required.", 400);
  }

  if (!isValidAppStoreUrl(url)) {
    return apiError(
      ErrorCode.VALIDATION_ERROR,
      "Invalid App Store URL. Must be an Apple App Store link containing an app ID (e.g., id123456789).",
      400
    );
  }

  const match = url.match(/id(\d+)/);
  if (!match) {
    return apiError(
      ErrorCode.VALIDATION_ERROR,
      "Could not extract app ID from URL.",
      400
    );
  }

  try {
    const res = await fetch(
      `https://itunes.apple.com/lookup?id=${match[1]}`,
      { next: { revalidate: 3600 } }
    );
    const data = await res.json();
    const app = data.results?.[0];

    if (!app) {
      return apiError(ErrorCode.APP_NOT_FOUND, "App not found.", 404);
    }

    return NextResponse.json({
      name: app.trackName,
      icon: app.artworkUrl512?.replace("512x512bb", "1024x1024bb"),
      iconThumb: app.artworkUrl100,
      description: app.description,
      genre: app.primaryGenreName,
      genres: app.genres || [],
      developer: app.artistName || null,
      rating: app.averageUserRating ? Math.round(app.averageUserRating * 10) / 10 : null,
      ratingCount: app.userRatingCount || null,
    });
  } catch {
    return apiError(ErrorCode.INTERNAL_ERROR, "Failed to fetch app data.", 500);
  }
}
