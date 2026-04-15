import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { SessionProvider } from "next-auth/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "aso.kitchen | AI App Icon Generator & Game Icon Creator",
    template: "%s | aso.kitchen",
  },
  description:
    "AI app icon generator and game icon creator. Generate, remix, and design mobile app icons, game icons, and app logos with AI. Production-ready 1024x1024 PNGs in seconds.",
  metadataBase: new URL("https://aso.kitchen"),
  openGraph: {
    title: "aso.kitchen | AI App Icon Generator & Game Icon Creator",
    description:
      "AI-powered app icon generator and game icon creator. Design mobile app icons, game icons, and app logos instantly.",
    url: "https://aso.kitchen",
    siteName: "ASO Kitchen",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "ASO Kitchen | AI App Icon Generator",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "aso.kitchen | AI App Icon Generator & Game Icon Creator",
    description:
      "AI-powered app icon generator and game icon creator. Design mobile app icons, game icons, and app logos instantly.",
    images: ["/og.png"],
  },
  keywords: [
    "AI app icon generator",
    "AI icon generator",
    "AI icon creator",
    "AI game icon generator",
    "AI game icon creator",
    "app icon maker",
    "app icon design",
    "app logo maker",
    "AI app logo generator",
    "mobile app icon generator",
    "game icon maker",
    "app store optimization",
    "ASO tool",
    "ASO",
    "icon remix",
    "seasonal app icons",
    "liveops icons",
    "app icon AI",
    "generate app icon",
    "iOS app icon generator",
    "Android app icon generator",
    "play store icon",
    "app store icon maker",
  ],
  authors: [{ name: "ASO Kitchen" }],
  creator: "ASO Kitchen",
  other: {
    "msapplication-TileColor": "#0a0a0c",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "ASO Kitchen",
              url: "https://aso.kitchen",
              description:
                "AI app icon generator and game icon creator. Generate, remix, and design mobile app icons, game icons, and app logos with AI.",
              applicationCategory: "DesignApplication",
              operatingSystem: "Web",
              offers: [
                {
                  "@type": "Offer",
                  price: "0",
                  priceCurrency: "USD",
                  name: "Free",
                  description: "10 credits/month",
                },
                {
                  "@type": "Offer",
                  price: "19",
                  priceCurrency: "USD",
                  name: "Pro",
                  billingIncrement: "P1M",
                  description:
                    "75 credits/month, all seasonal themes, unlimited history",
                },
                {
                  "@type": "Offer",
                  price: "39",
                  priceCurrency: "USD",
                  name: "Studio",
                  billingIncrement: "P1M",
                  description:
                    "200 credits/month, API access, all Pro features",
                },
              ],
              featureList: [
                "AI app icon generation",
                "AI game icon creation",
                "Icon remix from existing images",
                "Seasonal and LiveOps icon variants",
                "Batch generation",
                "Upscale to 4K resolution",
                "Background removal",
                "API access for automation",
              ],
              screenshot: "https://aso.kitchen/og.png",
              image: "https://aso.kitchen/asokitchen-icon.png",
            }),
          }}
        />
      </head>
      <body
        className={`${GeistSans.variable} ${GeistMono.variable} font-sans antialiased overflow-hidden h-dvh`}
      >
        <SessionProvider>
          <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
          <Toaster position="bottom-right" richColors />
        </SessionProvider>
      </body>
    </html>
  );
}
