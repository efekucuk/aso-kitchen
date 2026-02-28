import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

interface AdminResult {
  userId: string;
  email: string;
  plan: string;
}

function getAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS || "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  return getAdminEmails().includes(email.toLowerCase());
}

export async function requireAdmin(): Promise<AdminResult | NextResponse> {
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Authentication required.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  if (!isAdmin(session.user.email)) {
    return NextResponse.json(
      { error: "Admin access required.", code: "FORBIDDEN" },
      { status: 403 }
    );
  }

  return {
    userId: session.user.id,
    email: session.user.email || "",
    plan: (session.user as Record<string, unknown>).plan as string || "free",
  };
}

export function isAdminError(
  result: AdminResult | NextResponse
): result is NextResponse {
  return "status" in result && typeof (result as NextResponse).status === "number";
}
