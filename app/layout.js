
import Link from "next/link";
import { Sparkles } from "lucide-react";
import Header from "@/components/Header";
import BrandSymbol from "@/components/BrandSymbol";
import AppSplashLoader from "@/components/AppSplashLoader";
import SmoothScroll from "@/components/SmoothScroll";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { ConvexClientProvider } from "./ConvexClientProvider";
import { ClerkProvider } from "@clerk/nextjs";
import { shadesOfPurple } from "@clerk/themes";
import { Toaster } from "@/components/ui/sonner";
import { LEGAL_NAV_LINKS } from "@/lib/site-config";
import AdvancedPageTransition from "@/components/AdvancedPageTransition";
import { Analytics } from "@vercel/analytics/next";
import { GoogleAnalytics } from "@next/third-parties/google";

export const metadata = {
  metadataBase: new URL("https://evenzza.in"),
  title: {
    default: "Evenza — AI-Powered Event Management & Ticketing",
    template: "%s | Evenza",
  },
  description:
    "Discover, create, and manage events effortlessly with Evenza — AI-powered event generation, instant QR ticketing, and organizer analytics.",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    siteName: "Evenza",
    locale: "en_IN",
    url: "/",
    title: "Evenza — AI-Powered Event Management & Ticketing",
    description:
      "Discover, create, and manage events effortlessly with Evenza — AI-powered event generation, instant QR ticketing, and organizer analytics.",
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "Evenza — AI-Powered Event Management Platform",
      },
      {
        url: "/evenza-logo.png",
        width: 3200,
        height: 1120,
        alt: "Evenza Logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Evenza — AI-Powered Event Management & Ticketing",
    description:
      "Discover, create, and manage events effortlessly with Evenza — AI-powered event generation, instant QR ticketing, and organizer analytics.",
    images: ["/opengraph-image.png"],
  },
  icons: {
    icon: [
      { url: "/evenza-icon.png", type: "image/png" },
      { url: "/favicon.ico", type: "image/x-icon" },
    ],
    shortcut: "/favicon.ico",
    apple: "/evenza-icon.png",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="overflow-x-hidden max-w-full" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className={`bg-linear-to-br from-gray-950 via-zinc-900 to-stone-900 text-white overflow-x-hidden max-w-full min-h-screen relative`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <ClerkProvider
            appearance={{
              theme: shadesOfPurple,
            }}
          >
            <AppSplashLoader />
            
            <ConvexClientProvider>
              <SmoothScroll>
                <Header />

                <AdvancedPageTransition>
                  <main className="relative min-h-screen container mx-auto pt-40 md:pt-32 max-w-full overflow-x-hidden px-3 sm:px-6">
                    {/* {glow} */}
                    <div className="pointer-events-none overflow-hidden max-w-full">
                      <div className="absolute top-1.5 left-1/4 h-80 w-80 bg-pink-600/40 rounded-full blur-3xl"></div>
                      <div className="absolute bottom-1.5 right-1/4 h-80 w-80 bg-stone-200/30 rounded-full blur-3xl"></div>
                    </div>

                    <div className="relative z-10 min-h-[70vh] max-w-full overflow-x-hidden">{children}</div>

                    {/* {footer} */}
                    <footer className="relative z-10 border-t border-gray-800/80 max-w-7xl py-8 px-6 mx-auto space-y-5 overflow-hidden">
                      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <BrandSymbol />
                        </div>

                        <nav
                          aria-label="Legal and Support Links"
                          className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs sm:text-sm text-gray-400"
                        >
                          {LEGAL_NAV_LINKS.map((item) => (
                            <Link
                              key={item.href}
                              href={item.href}
                              className="hover:text-purple-300 transition-colors"
                            >
                              {item.label}
                            </Link>
                          ))}
                        </nav>
                      </div>

                      <div className="pt-4 border-t border-gray-800/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-400 text-center sm:text-left">
                        <span>
                          All Rights Reserved &copy; Evenza 2026 • AI-Powered Event Management Platform
                        </span>
                        <Link
                          href="/developer"
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-purple-500/30 bg-purple-950/40 text-purple-300 hover:text-white hover:bg-purple-900/60 hover:border-purple-400 transition-all font-medium text-xs shadow-xs"
                        >
                          <Sparkles className="w-3 h-3 text-purple-400" />
                          <span>Know about Evenza Developer</span>
                          <span className="text-purple-400 font-bold">→</span>
                        </Link>
                      </div>
                    </footer>
                    <Toaster richColors />
                  </main>
                </AdvancedPageTransition>
              </SmoothScroll>
            </ConvexClientProvider>
          </ClerkProvider>
        </ThemeProvider>
        <Analytics />
        {process.env.NEXT_PUBLIC_GA_ID && (
          <GoogleAnalytics
            gaId={process.env.NEXT_PUBLIC_GA_ID}
          />
        )}
      </body>
    </html>
  );
}
