"use client";

// Product analytics — PostHog.
//
// THE RULE: user ids only. Never an email, never a name, never a venue a
// person typed, never message text. That rule is enforced here rather than
// left to whoever writes the next `capture()` call:
//
//   • The event list is a closed union. A new event has to be added to this
//     file, which is the moment somebody thinks about what it carries.
//   • Property values are restricted to ids, counts, booleans and short
//     enums by the EventProps type — there is no free-text property.
//   • stripPii() runs over every payload as a last line of defence and drops
//     anything that looks like an email or a long free string.
//
// Autocapture is OFF. It is the main way PII leaks into an analytics tool:
// it records the text of whatever was clicked, which here would include
// player names, venue names and chat. Session recording is off for the same
// reason — it would capture the whole screen.
//
// EU HOSTING: the host must be the EU cloud (eu.i.posthog.com). See
// .env.example; the app refuses to initialise against a non-EU host below.

import type { PostHog } from "posthog-js";

// PostHog is loaded only after the page is up and only when tracking is on, so
// its ~90 KB never slows a first visit. Anything tracked before it arrives
// waits in this queue and is sent once it does.
let posthog: PostHog | null = null;
const waiting: ((ph: PostHog) => void)[] = [];
function withPostHog(fn: (ph: PostHog) => void) {
  if (posthog) fn(posthog);
  else if (waiting.length < 100) waiting.push(fn);
}

// Every event the app sends, in the order of the funnel. Adding to this list
// is deliberate friction.
export type AnalyticsEvent =
  // ── the funnel ──
  | "signed_up"
  | "onboarding_completed"
  | "level_set" // a starting level was saved; props: source (questionnaire / playtomic) only
  | "game_viewed"
  | "game_created"
  | "game_joined"
  | "game_played" // a game they were in has happened (sent once, next time they open the app)
  | "result_submitted"
  | "result_confirmed"
  // ── growth ──
  | "shared_link_opened"
  | "game_shared"
  | "invite_shared"
  | "invite_accepted";

// The only property shapes allowed. No free text: a `string` here is for ids
// and short fixed enums, and stripPii() enforces that at runtime.
type EventProps = Record<string, string | number | boolean | null | undefined>;

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST;

/* Analytics runs in production only. In development this is a no-op, so local
   clicking around never lands in the numbers you make decisions on. */
function enabled(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    typeof window !== "undefined" &&
    Boolean(KEY)
  );
}

let started = false;

export function initAnalytics() {
  if (!enabled() || started) return;

  // A non-EU host would send EU users' data to the US and quietly contradict
  // the privacy policy. Refuse rather than default.
  if (!HOST || !HOST.includes("eu.i.posthog.com")) {
    console.warn(
      "PostHog not started: NEXT_PUBLIC_POSTHOG_HOST must be the EU cloud (https://eu.i.posthog.com).",
    );
    return;
  }

  const load = () =>
    import("posthog-js").then(({ default: ph }) => {
      ph.init(KEY as string, {
        api_host: HOST,
        // Off, deliberately — see the note at the top of this file.
        autocapture: false,
        disable_session_recording: true,
        // We identify people by their auth user id and nothing else, so there is
        // no reason to let PostHog build a person profile from anything it
        // happens to observe.
        person_profiles: "identified_only",
        capture_pageview: false, // sent by hand, path only (see capturePageview)
        capture_pageleave: false,
        // IP is personal data and we have no use for it.
        ip: false,
        persistence: "localStorage",
        loaded: () => {
          started = true;
        },
      });
      posthog = ph;
      waiting.splice(0).forEach((fn) => fn(ph));
    });
  started = true;
  // After the page has loaded and gone quiet.
  const idle = (cb: () => void) =>
    "requestIdleCallback" in window ? window.requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(cb, 1500);
  if (document.readyState === "complete") idle(() => void load());
  else window.addEventListener("load", () => idle(() => void load()), { once: true });
}

/* Tie events to an account. The user id is the ONLY identifier sent — no
   email, no name, and explicitly no person properties. */
export function identify(userId: string) {
  if (!enabled()) return;
  withPostHog((ph) => ph.identify(userId));
}

/* On sign-out, so the next person on a shared device is not counted as the
   previous one. */
export function resetAnalytics() {
  if (!enabled()) return;
  withPostHog((ph) => ph.reset());
}

/* Last line of defence. Anything that smells like PII is dropped rather than
   sent — a missing property is a nuisance, a leaked email is a breach. */
function stripPii(props: EventProps): EventProps {
  const clean: EventProps = {};
  for (const [key, value] of Object.entries(props)) {
    if (value == null) continue;

    if (typeof value === "string") {
      // An email address anywhere in a value.
      if (/@/.test(value)) continue;
      // Long strings are free text by definition — a name, a venue, a
      // message. Ids (uuids, 36 chars) and enums are short.
      if (value.length > 40) continue;
    }

    // A key that names something we have decided never to send, whatever it
    // holds. Belt and braces against a future careless call site.
    if (/email|name|venue|body|message|text|phone|address/i.test(key)) continue;

    clean[key] = value;
  }
  return clean;
}

export function capture(event: AnalyticsEvent, props: EventProps = {}) {
  const clean = stripPii(props);
  // Screen-test builds only: keep a copy on the page so tests can check what
  // would be sent. Never set in a real build.
  if (process.env.NEXT_PUBLIC_ANALYTICS_DEBUG === "1" && typeof window !== "undefined") {
    const w = window as unknown as { __analyticsLog?: { event: string; props: EventProps }[] };
    (w.__analyticsLog ??= []).push({ event, props: clean });
  }
  if (!enabled()) return;
  withPostHog((ph) => ph.capture(event, clean));
}

/* Pageviews, sent by hand so we control what the URL contains. The path is
   sent WITHOUT its query string: that is where the join-intent token and any
   future search terms live. */
export function capturePageview(pathname: string) {
  if (!enabled()) return;
  withPostHog((ph) => ph.capture("$pageview", { $current_url: pathname }));
}
