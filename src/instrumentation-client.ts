// Client-side instrumentation: Sentry in the browser, plus PostHog start-up.
// Next runs this before the app becomes interactive (see the
// instrumentation-client file convention).
//
// SPEED: Sentry is ~60 KB+ of code, so it isn't part of the first download.
// It loads once the page is up and quiet, and only when error reporting is
// switched on (a DSN is set). Any error in those first moments is held here
// and reported as soon as Sentry arrives, so nothing is lost.

import { sentryEnabled, sharedSentryOptions } from "@/lib/sentry-shared";
import { initAnalytics } from "@/lib/analytics";

type SentryModule = typeof import("@sentry/nextjs");
let sentry: SentryModule | null = null;

if (typeof window !== "undefined" && sentryEnabled) {
  const early: unknown[] = [];
  const keep = (e: ErrorEvent | PromiseRejectionEvent) => {
    if (early.length < 20) early.push("reason" in e ? e.reason : (e.error ?? e.message));
  };
  window.addEventListener("error", keep);
  window.addEventListener("unhandledrejection", keep);

  const load = () =>
    import("@sentry/nextjs")
      .then((S) => {
        // Wrapped so a failure in one tool cannot stop the other, or the app.
        try {
          S.init({
            ...sharedSentryOptions,
            // Browser-side replay is deliberately NOT enabled: it records the
            // screen, which here means player names, chat and email fields.
            integrations: [],
          });
          sentry = S;
          window.removeEventListener("error", keep);
          window.removeEventListener("unhandledrejection", keep);
          early.splice(0).forEach((err) => S.captureException(err));
        } catch (err) {
          console.error("Sentry (client) failed to start:", err);
        }
      })
      .catch((err) => console.error("Sentry (client) failed to load:", err));

  const idle = (cb: () => void) =>
    "requestIdleCallback" in window ? window.requestIdleCallback(cb, { timeout: 3000 }) : setTimeout(cb, 1000);
  if (document.readyState === "complete") idle(() => void load());
  else window.addEventListener("load", () => idle(() => void load()), { once: true });
}

try {
  initAnalytics();
} catch (err) {
  console.error("PostHog failed to start:", err);
}

// Lets Sentry tie an error to the navigation that caused it (once it's loaded).
export const onRouterTransitionStart: SentryModule["captureRouterTransitionStart"] = (...args) =>
  sentry?.captureRouterTransitionStart(...args);

// The service worker. Registered here rather than in a component so it
// happens once per page load, not once per mount.
//
// Production only: in development it would cache dev-server assets and serve
// them back after an edit, which looks exactly like your changes not saving.
if (
  process.env.NODE_ENV === "production" &&
  typeof window !== "undefined" &&
  "serviceWorker" in navigator
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      // Never fatal — the app works fine without it; it only loses the
      // asset cache and Chrome’s install prompt.
      console.error("Service worker registration failed:", err);
    });
  });
}
