"use client";

import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function SignInContent() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/";
  const error = searchParams.get("error");

  return (
    <div className="relative min-h-screen overflow-hidden bg-black">
      {/* Animated gradient blobs */}
      <div className="absolute inset-0">
        <div className="absolute -left-[10%] -top-[15%] h-[55%] w-[55%] animate-[blob1_18s_ease-in-out_infinite] rounded-full bg-[#20B870]/40 blur-[100px]" />
        <div className="absolute -right-[5%] top-[0%] h-[50%] w-[50%] animate-[blob2_22s_ease-in-out_infinite] rounded-full bg-[#1FA494]/35 blur-[100px]" />
        <div className="absolute -bottom-[10%] -left-[5%] h-[50%] w-[50%] animate-[blob3_20s_ease-in-out_infinite] rounded-full bg-[#1FA494]/30 blur-[100px]" />
        <div className="absolute -bottom-[5%] -right-[10%] h-[45%] w-[45%] animate-[blob4_25s_ease-in-out_infinite] rounded-full bg-[#20B870]/25 blur-[100px]" />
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

      {/* Centered glass card */}
      <div className="relative z-10 flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.04] p-8 shadow-2xl backdrop-blur-2xl">
          {/* Inner glow ring */}
          <div className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/[0.06]" />

          <div className="relative space-y-6">
            {/* Branding */}
            <div className="space-y-4 text-center">
              <img
                src="/asokitchen-logo.png"
                alt="ASO Kitchen"
                height={40}
                className="mx-auto h-10 w-auto"
              />
              <p className="text-sm leading-relaxed text-white/60">
                AI-powered ASO that converts.
                <br />
                Sign in to skyrocket your downloads.
              </p>
            </div>

            {/* Error */}
            {error && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-center text-sm text-red-300">
                {error === "OAuthAccountNotLinked"
                  ? "This email is already associated with another account."
                  : ["OAuthCallback", "OAuthSignin", "Callback"].includes(error)
                    ? "Sign-in was cancelled."
                    : "Something went wrong. Please try again."}
              </div>
            )}

            {/* Google sign-in */}
            <button
              onClick={() => signIn("google", { callbackUrl })}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.06] px-4 py-3 text-sm font-medium text-white transition-all hover:bg-white/[0.12] active:scale-[0.98]"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24">
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
              Continue with Google
            </button>

            {/* Legal */}
            <p className="text-center text-[11px] leading-relaxed text-white/30">
              By signing in, you agree to our{" "}
              <a
                href="https://aso.kitchen/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/50 underline underline-offset-2 transition-colors hover:text-white/70"
              >
                Terms of Service
              </a>{" "}
              and{" "}
              <a
                href="https://aso.kitchen/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/50 underline underline-offset-2 transition-colors hover:text-white/70"
              >
                Privacy Policy
              </a>
              .
            </p>
          </div>
        </div>
      </div>

    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-black">
          <div className="text-sm text-white/40">Loading...</div>
        </div>
      }
    >
      <SignInContent />
    </Suspense>
  );
}
