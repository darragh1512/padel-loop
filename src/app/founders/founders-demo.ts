// Made-up numbers for the founders' dashboard, for trying its layout and
// showing it to someone, on this computer only. Every screen that uses them
// says DEMO. Never real, never saved anywhere: nothing here is sent to or
// written to any database.
//
// Three locks keep it off the live app:
//   1. It only switches on in a build made with NEXT_PUBLIC_FOUNDERS_DEMO=1,
//      which only the local scripts set (npm run demo, the screenshot script).
//      In any other build this file isn't even loaded.
//   2. Even then, only when the page is opened from this computer or the home
//      Wi-Fi (localhost, 127.0.0.1, 192.168.x.x and the like).
//   3. next.config.ts stops a Vercel build that has the setting at all.

import type { ErrorsReport, Overview } from "./founders-data";

export const DEMO_BUILD = process.env.NEXT_PUBLIC_FOUNDERS_DEMO === "1";

/** True only in a demo build opened from this computer or the local network. */
export function demoAllowedHere(): boolean {
  if (!DEMO_BUILD || typeof location === "undefined") return false;
  const h = location.hostname;
  return (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "[::1]" ||
    h.endsWith(".localhost") ||
    /^192\.168\./.test(h) ||
    /^10\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

// A fixed sequence of "random" numbers, so the demo looks the same every time.
function seq(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const monday = (d: Date) => {
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  m.setUTCDate(m.getUTCDate() - ((m.getUTCDay() + 6) % 7));
  return m;
};

const VENUES = ["House of Padel", "Westwood Leopardstown", "Druid Padel Kimmage", "OB Padel", "Star Padel", "Dublin Sports Dome", "Padel PSLC Portmarnock"];

/** A launch that's going well: steady sign-ups, growing weeks. */
export function demoOverview(days: number, now = new Date()): Overview {
  const rnd = seq(20261207 + days);
  const signups_by_day = Array.from({ length: days }, (_, i) => {
    const d = new Date(now.getTime() - (days - 1 - i) * 86400000);
    const weekend = [0, 6].includes(d.getUTCDay());
    const trend = 1 + (i / days) * 1.6;
    return { day: dayKey(d), count: Math.max(0, Math.round((weekend ? 5 : 3) * trend * (0.55 + rnd() * 0.9))) };
  });
  const thisMonday = monday(now);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const w = new Date(thisMonday.getTime() - (7 - i) * 7 * 86400000);
    const growth = 1 + i * 0.22;
    const created = Math.round(14 * growth + rnd() * 5);
    const active = Math.round(38 * growth + rnd() * 8);
    return {
      week: dayKey(w),
      signups: Math.round(18 * growth + rnd() * 6),
      active,
      games_created: created,
      games_filled: Math.round(created * (0.68 + rnd() * 0.2)),
      came_back: Math.round(active * (0.48 + rnd() * 0.18)),
      next_week_over: i < 7,
    };
  });
  const signups = signups_by_day.reduce((n, d) => n + d.count, 0);
  const created = weeks.slice(-Math.ceil(days / 7)).reduce((n, w) => n + w.games_created, 0);
  const filled = weeks.slice(-Math.ceil(days / 7)).reduce((n, w) => n + w.games_filled, 0);
  const top_venues = VENUES.map((name, i) => {
    const games = Math.round((created * (0.3 - i * 0.035)) * (days === 28 ? 1 : 2.6));
    return { name, games, filled: Math.round(games * (0.72 - i * 0.02)) };
  }).sort((a, b) => b.games - a.games);
  return {
    days,
    generated_at: now.toISOString(),
    signups_by_day,
    weeks,
    totals: {
      players: 412,
      signups,
      active: weeks[weeks.length - 1].active,
      games_created: created,
      games_filled: filled,
      games_cancelled: Math.round(created * 0.06),
      events_run: days === 28 ? 6 : 14,
      event_players: days === 28 ? 104 : 238,
      leagues: 3,
      ladders: 2,
      tournaments: 1,
      reports_waiting: 1,
      enquiries_new: 2,
    },
    top_venues,
    enquiries: [
      { id: 1, company: "Example Energy (demo)", contact_name: "Demo Contact", email: "someone@example.com", phone: null, team_size: 24, preferred_dates: "A Thursday in January", venue_preference: "South Dublin", package: "team_social", message: "Made-up enquiry for the demo.", status: "new", created_at: new Date(now.getTime() - 2 * 86400000).toISOString() },
      { id: 2, company: "Sample Software Ltd (demo)", contact_name: "Demo Person", email: "team@example.com", phone: null, team_size: 16, preferred_dates: "February", venue_preference: null, package: "corporate_cup", message: null, status: "contacted", created_at: new Date(now.getTime() - 9 * 86400000).toISOString() },
    ],
  };
}

export const DEMO_ERRORS: ErrorsReport = {
  connected: true,
  issues: [{ title: "Demo: a made-up error, to show the layout", culprit: "demo", count: 3, users: 2, lastSeen: new Date().toISOString(), link: "#" }],
};
