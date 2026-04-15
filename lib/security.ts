import { NextRequest } from "next/server";

const ALLOWED_ORIGINS = [
  process.env.NEXTAUTH_URL,
  "https://app.aso.kitchen",
  "https://aso.kitchen",
  "https://www.aso.kitchen",
].filter(Boolean) as string[];

/**
 * Validate that a state-changing request comes from an allowed origin (CSRF protection).
 * Returns true if the origin is valid, false otherwise.
 */
export function validateOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");

  // If no origin header (same-origin requests, non-browser clients), check referer
  if (!origin) {
    if (!referer) return true; // Allow requests without origin (e.g., curl, server-to-server)
    try {
      const refererOrigin = new URL(referer).origin;
      return ALLOWED_ORIGINS.some((allowed) => refererOrigin === allowed);
    } catch {
      return false;
    }
  }

  return ALLOWED_ORIGINS.some((allowed) => origin === allowed);
}

/**
 * Sanitize user-provided prompt text to prevent injection.
 * Removes control characters and limits length.
 */
export function sanitizePrompt(text: string, maxLength: number = 2000): string {
  return text
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "") // Remove control chars
    .trim()
    .slice(0, maxLength);
}

/**
 * Security headers to add to all responses.
 */
export const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-XSS-Protection": "0",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};
