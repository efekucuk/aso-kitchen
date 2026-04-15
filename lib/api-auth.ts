import { auth } from "@/lib/auth";
import { apiError, ErrorCode } from "@/lib/errors";
import type { NextResponse } from "next/server";

interface AuthResult {
  userId: string;
  plan: string;
}

/**
 * Extract the authenticated user from the session. Returns 401 if not authenticated.
 */
export async function requireAuth(): Promise<
  AuthResult | NextResponse
> {
  const session = await auth();

  if (!session?.user?.id) {
    return apiError(ErrorCode.UNAUTHORIZED, "Authentication required.", 401);
  }

  return {
    userId: session.user.id,
    plan: (session.user as Record<string, unknown>).plan as string || "free",
  };
}

/**
 * Type guard to check if requireAuth returned an error response.
 */
export function isAuthError(
  result: AuthResult | NextResponse
): result is NextResponse {
  return "status" in result && typeof (result as NextResponse).status === "number";
}
