import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { checkAuthRateLimit } from "@/lib/rate-limit-redis";

const publicPaths = [
  "/auth/signin",
  "/auth/error",
  "/api/auth",
  "/api/stripe/webhook", // Stripe webhooks bypass auth (signature-verified separately)
  "/terms",
  "/privacy",
];

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-XSS-Protection": "0",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.r2.dev https://*.r2.cloudflarestorage.com https://replicate.delivery https://pbxt.replicate.delivery https://*.mzstatic.com https://lh3.googleusercontent.com; connect-src 'self' https://api.stripe.com; frame-src https://js.stripe.com; font-src 'self'; object-src 'none'; base-uri 'self'",
};

function isPublic(pathname: string): boolean {
  return publicPaths.some((p) => pathname.startsWith(p));
}

function addSecurityHeaders(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

function validateOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");

  const allowedOrigins = [
    process.env.NEXTAUTH_URL,
    "https://app.aso.kitchen",
    "https://aso.kitchen",
    "https://www.aso.kitchen",
  ].filter(Boolean);

  if (!origin) {
    // No origin header — check referer as fallback
    if (!referer) return false; // Reject requests with neither origin nor referer
    try {
      const refererOrigin = new URL(referer).origin;
      return allowedOrigins.some((allowed) => refererOrigin === allowed);
    } catch {
      return false;
    }
  }

  return allowedOrigins.some((allowed) => origin === allowed);
}

function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const adminEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return adminEmails.includes(email.toLowerCase());
}

export default auth(async (req) => {
  const { pathname } = req.nextUrl;

  // Allow public paths
  if (isPublic(pathname)) {
    // Rate limit auth sign-in POST only (not session checks, callbacks, CSRF tokens)
    // Auth.js fires multiple internal subrequests per sign-in flow — rate-limiting
    // all of them causes false positives on normal sign-in/sign-out.
    if (pathname.startsWith("/api/auth/signin") && req.method === "POST") {
      const ip =
        req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        req.headers.get("x-real-ip") ||
        "unknown";
      const rl = await checkAuthRateLimit(ip);
      if (!rl.allowed) {
        return addSecurityHeaders(
          NextResponse.json(
            { error: "Too many requests", code: "RATE_LIMITED" },
            { status: 429 }
          )
        );
      }
    }
    if (pathname.startsWith("/api/auth")) {
      const response = addSecurityHeaders(NextResponse.next());
      response.headers.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate"
      );
      return response;
    }
    return addSecurityHeaders(NextResponse.next());
  }

  // Admin routes: require admin email
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    if (!req.auth?.user) {
      if (pathname.startsWith("/api/admin")) {
        return addSecurityHeaders(
          NextResponse.json(
            { error: "Unauthorized", code: "UNAUTHORIZED" },
            { status: 401 }
          )
        );
      }
      return NextResponse.redirect(new URL("/", req.url));
    }

    if (!isAdminEmail(req.auth.user.email)) {
      if (pathname.startsWith("/api/admin")) {
        return addSecurityHeaders(
          NextResponse.json(
            { error: "Admin access required.", code: "FORBIDDEN" },
            { status: 403 }
          )
        );
      }
      return NextResponse.redirect(new URL("/", req.url));
    }

    return addSecurityHeaders(NextResponse.next());
  }

  // API v1 routes: authenticate via API key (handled in the route itself)
  // Skip CSRF for v1 — these are external API calls with Bearer token auth, not cookie-based
  if (pathname.startsWith("/api/v1/")) {
    return addSecurityHeaders(NextResponse.next());
  }

  // CSRF origin check on state-changing API methods
  if (
    pathname.startsWith("/api/") &&
    ["POST", "PUT", "DELETE", "PATCH"].includes(req.method)
  ) {
    if (!validateOrigin(req)) {
      return addSecurityHeaders(
        NextResponse.json(
          { error: "Invalid origin", code: "FORBIDDEN" },
          { status: 403 }
        )
      );
    }
  }

  // API routes: return 401 for unauthenticated requests
  if (pathname.startsWith("/api/")) {
    if (!req.auth?.user) {
      return addSecurityHeaders(
        NextResponse.json(
          { error: "Unauthorized", code: "UNAUTHORIZED" },
          { status: 401 }
        )
      );
    }
    return addSecurityHeaders(NextResponse.next());
  }

  // Pages: redirect to sign-in for unauthenticated users
  if (!req.auth?.user) {
    const signInUrl = new URL("/auth/signin", req.url);
    signInUrl.searchParams.set("callbackUrl", req.url);
    return NextResponse.redirect(signInUrl);
  }

  return addSecurityHeaders(NextResponse.next());
});

export const runtime = "nodejs";

export const config = {
  matcher: [
    // Match all routes except static files and _next internals
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
