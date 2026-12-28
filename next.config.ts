import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

// The founders' dashboard's made-up DEMO numbers are for this computer only
// (src/app/founders/founders-demo.ts). A Vercel build must never carry them.
if (process.env.VERCEL && process.env.NEXT_PUBLIC_FOUNDERS_DEMO) {
  throw new Error("NEXT_PUBLIC_FOUNDERS_DEMO is for local demos only. Remove it from the Vercel settings.");
}

const nextConfig: NextConfig = {
  // Pin the project root to this folder so Next.js doesn't get confused
  // by a leftover lockfile in a parent directory.
  turbopack: {
    root: __dirname,
  },
  // Hide the floating Next.js dev-tools badge during local development —
  // it has no effect on the deployed site (and keeps screenshots clean).
  devIndicators: false,
  // The demo (npm run demo) can be opened on a phone on the same Wi-Fi. The dev
  // server only lets this computer's own address load its pages unless told
  // otherwise, so the demo passes its Wi-Fi address in. Never set on Vercel.
  allowedDevOrigins: process.env.DEMO_LAN_HOST ? [process.env.DEMO_LAN_HOST] : undefined,
  // Lets a link animate one screen into the next, such as Home's court growing
  // into the game page's header.
  // The welcome email's template is read from emails/ when it's sent, so it
  // has to travel with that part of the app when it's deployed.
  outputFileTracingIncludes: {
    "/api/email/welcome": ["./emails/welcome.html"],
    // The share pictures' fonts (src/app/og-fonts.ts) are read from disk.
    "/games/[id]/opengraph-image": ["./assets/og-fonts/*.ttf"],
    "/events/[id]/opengraph-image": ["./assets/og-fonts/*.ttf"],
    "/tournaments/[id]/opengraph-image": ["./assets/og-fonts/*.ttf"],
    "/venues/[slug]/opengraph-image": ["./assets/og-fonts/*.ttf"],
  },
  experimental: {
    viewTransition: true,
  },
  // padelloop.ie's front page is the landing page; every other address on that
  // domain is the app as normal. The app's current address is unaffected.
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          has: [{ type: "host", value: "(www\\.)?padelloop\\.ie" }],
          destination: "/landing",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

// Sentry's build step. Its only job here is SOURCE MAPS: without them a
// production stack trace is minified rubbish like `a.b is not a function` at
// `page-4f2c.js:1:20481`, which tells you nothing.
//
// The maps are uploaded to Sentry and then DELETED from the deployed output
// (widenClientFileUpload + hideSourceMaps), so they are readable in the issue
// view without being downloadable from the public site — a source map on a
// public URL hands anyone your unminified source.
//
// Uploading needs SENTRY_AUTH_TOKEN at build time. Without it the build still
// succeeds; you just get unreadable traces, which is why the token belongs in
// the Vercel environment, not only on your laptop.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // Quiet unless something is wrong.
  silent: true,

  // Upload maps for the whole client bundle, not just page chunks.
  widenClientFileUpload: true,

  // Strip the maps from the build output after upload.
  sourcemaps: {
    deleteSourcemapsAfterUpload: true,
  },

  // Routes Sentry's own browser requests through this app's domain, so an ad
  // blocker doesn't silently swallow error reports.
  tunnelRoute: "/monitoring",

});
