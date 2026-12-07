import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./ios.css";
import "./modes.css";
import "./social.css";
import localFont from "next/font/local";

// The landing page's display face, Space Grotesk (SIL Open Font License), also
// sets the app's large page titles and the big level number, so the app and
// padelloop.ie look like one brand. Everything else stays the phone's own
// font. Served from this site; nothing is fetched from Google.
// To go back to the system font everywhere, delete --font-display's use in ios.css.
const display = localFont({
  src: "./landing/fonts/space-grotesk-latin.woff2",
  weight: "300 700",
  display: "swap",
  variable: "--font-display",
  fallback: ["-apple-system", "BlinkMacSystemFont", "system-ui", "sans-serif"],
});

// The two mode faces (see DESIGN.md, "Three modes"). Social nights set their
// numbers in Space Mono; competitive screens set scores and titles in Anton, a
// condensed poster face. Neither is preloaded: only those screens use them,
// so every other page downloads nothing extra. Both SIL Open Font License.
const mono = localFont({
  src: [
    { path: "./landing/fonts/space-mono-400-latin.woff2", weight: "400" },
    { path: "./landing/fonts/space-mono-700-latin.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  variable: "--font-mono",
  fallback: ["ui-monospace", "Menlo", "monospace"],
});
const condensed = localFont({
  src: "./landing/fonts/anton-latin.woff2",
  weight: "400",
  display: "swap",
  preload: false,
  variable: "--font-condensed",
  fallback: ["Impact", "Haettenschweiler", "Arial Narrow", "sans-serif"],
});

// Social's poster face (DESIGN.md, "Social: the court wall"): Archivo Black for
// headlines only, never body text. SIL Open Font License. Not preloaded: only
// Social screens use it.
const poster = localFont({
  src: "./landing/fonts/archivo-black-latin.woff2",
  weight: "400",
  display: "swap",
  preload: false,
  variable: "--font-poster",
  fallback: ["Arial Black", "Helvetica Neue", "sans-serif"],
});

export const metadata: Metadata = {
  // Turns addresses like /games/12 into full links in preview cards, which
  // WhatsApp and iMessage need. NEXT_PUBLIC_SITE_URL can override it once the
  // app has its own domain.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://padel-loop-one.vercel.app"),
  title: "Padel Loop",
  description: "Find and join a padel game near you, at your level.",

  // Home-screen icons. iOS ignores the manifest's icons array and reads
  // apple-touch-icon instead, so both have to be declared.
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180" },
      { url: "/icons/apple-touch-icon-167.png", sizes: "167x167" },
      { url: "/icons/apple-touch-icon-152.png", sizes: "152x152" },
      { url: "/icons/apple-touch-icon-120.png", sizes: "120x120" },
    ],
  },

  // Next emits the standardised `mobile-web-app-capable`. Safari only
  // learned that name recently — iOS 16 and earlier still read Apple’s
  // original, and without it the app launches inside Safari chrome instead
  // of standalone. One tag, and it is the difference between this being an
  // installed app and a bookmark.
  other: {
    "apple-mobile-web-app-capable": "yes",
  },

  appleWebApp: {
    capable: true, // launches without Safari chrome once added
    title: "Padel Loop",
    // "default" gives dark status bar text on light screens and light text on
    // dark ones. "black-translucent" would force white text, which disappears
    // on the light screens.
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2F2F7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  // WITHOUT THIS, every env(safe-area-inset-*) in the app resolves to 0.
  // The bottom nav already asks for that inset; until viewport-fit is
  // cover it was asking for nothing, and in standalone the nav would sit
  // under the home indicator.
  viewportFit: "cover",
  // Stops iOS zooming the page when a text field is focused, which in a
  // standalone app leaves the layout zoomed with no way to pinch back.
  maximumScale: 1,
  width: "device-width",
  initialScale: 1,
};

import AppleSplash from "@/components/AppleSplash";
import InstallPrompt from "@/components/InstallPrompt";
import OfflineBanner from "@/components/OfflineBanner";
import LaunchTracking from "@/components/LaunchTracking";
import PushManager from "@/components/PushManager";
import NativeLinks from "@/components/NativeLinks";
import SocialDefs from "@/components/social/SocialDefs";
import { WORLD_PREPAINT } from "@/lib/world";

export default function RootLayout({
  children,
  sheet,
}: Readonly<{ children: React.ReactNode; sheet: React.ReactNode }>) {
  return (
    // suppressHydrationWarning: the head script below may set data-mode on
    // <html> before React starts (Home and Discover's world), on purpose.
    <html lang="en" className={`${display.variable} ${mono.variable} ${condensed.variable} ${poster.variable}`} suppressHydrationWarning>
      <head>
        {/* Social or Competitive, before the first paint (World.tsx). */}
        <script dangerouslySetInnerHTML={{ __html: WORLD_PREPAINT }} />
        <AppleSplash />
      </head>
      <body className="min-h-dvh antialiased">
        <SocialDefs />
        {/* The app shell. Fluid to the viewport on phones (the prototype's
            402px frame is a canvas, not a constraint) and capped on wider
            screens so the design keeps its one-column reading measure.
            Bottom padding clears the fixed bottom navigation. */}
        <div className="ios-behind mx-auto w-full max-w-md min-h-dvh relative pb-28 pt-[env(safe-area-inset-top)]">
          {children}
        </div>
        {/* A sheet rising over the current screen, such as New Game. */}
        {sheet}
        <InstallPrompt />
        <OfflineBanner />
        <LaunchTracking />
        <PushManager />
        <NativeLinks />
      </body>
    </html>
  );
}
