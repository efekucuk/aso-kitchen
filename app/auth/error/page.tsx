"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";

function ErrorContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");

  const errorMessages: Record<string, string> = {
    Configuration: "There is a problem with the server configuration.",
    AccessDenied: "Access denied. You do not have permission to sign in.",
    Verification: "The verification link has expired or has already been used.",
    Default: "An unexpected error occurred during authentication.",
  };

  const message = errorMessages[error || ""] || errorMessages.Default;

  return (
    <div className="relative min-h-screen overflow-hidden bg-black">
      {/* Subtle gradient background */}
      <div className="absolute inset-0">
        <div className="absolute -left-[10%] -top-[15%] h-[55%] w-[55%] rounded-full bg-[#20B870]/20 blur-[120px]" />
        <div className="absolute -bottom-[10%] -right-[10%] h-[50%] w-[50%] rounded-full bg-[#1FA494]/15 blur-[120px]" />
      </div>

      {/* Noise texture for depth */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
          backgroundRepeat: "repeat",
          backgroundSize: "256px 256px",
        }}
      />

      <div className="relative z-10 flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm space-y-6 text-center">
          <img
            src="/asokitchen-icon.png"
            alt="ASO Kitchen"
            width={48}
            height={48}
            className="mx-auto rounded-xl"
          />

          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Authentication Error
            </h1>
            <p className="text-sm text-white/60">{message}</p>
          </div>

          <Link
            href="/auth/signin"
            className="inline-flex items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.06] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/[0.12]"
          >
            Try Again
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AuthErrorPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-black">
          <div className="text-sm text-white/40">Loading...</div>
        </div>
      }
    >
      <ErrorContent />
    </Suspense>
  );
}
