// BADGES — a player's achievements, for turning up and taking part. Activity
// only, on purpose: no badges for winning yet.
//   • Games played    — first game, then 5 / 10 / 25 / 50 / 100
//   • Games organised — first one, then 5 / 10 / 25
//   • Connections     — first one, then 10 / 25 / 50 / 100
//   • Results recorded — first one, then 10 / 25 (confirmed scores entered)
//
// A game counts once it has happened and wasn't cancelled, whether or not
// anyone recorded a result, so badges arrive from the very first game.
//
// Badges are DERIVED, not stored: every tier is a pure function of data the
// app already holds. No table to drift, no award job, and "retroactive" is
// automatic, because an existing player's history is already the input.

import { supabase } from "@/lib/supabaseClient";

export type BadgeFamily = "games" | "organised" | "connections" | "results";

// One rung of a family: earned once `value` reaches `threshold`.
export type Badge = {
  id: string; // e.g. "games-25"
  family: BadgeFamily;
  threshold: number;
  title: string; // the badge face, e.g. "25 Games"
  blurb: string; // what it took, in plain English
};

// A family with the player's standing in it.
export type BadgeProgress = {
  family: BadgeFamily;
  label: string; // "Games Played"
  value: number; // where the player is now
  earned: Badge[]; // every tier cleared, lowest first
  next: Badge | null; // the next rung, or null once the family is maxed
};

const THRESHOLDS: Record<BadgeFamily, number[]> = {
  games: [1, 5, 10, 25, 50, 100],
  organised: [1, 5, 10, 25],
  connections: [1, 10, 25, 50, 100],
  results: [1, 10, 25],
};

const FAMILY_LABEL: Record<BadgeFamily, string> = {
  games: "Games Played",
  organised: "Games Organised",
  connections: "Connections",
  results: "Results Recorded",
};

function badgeTitle(family: BadgeFamily, n: number): string {
  if (n === 1) {
    return { games: "First Game", organised: "First Game Organised", connections: "First Connection", results: "First Result" }[family];
  }
  return { games: `${n} Games`, organised: `Organised ${n}`, connections: `${n} Connections`, results: `${n} Results` }[family];
}

function badgeBlurb(family: BadgeFamily, n: number): string {
  const s = n === 1 ? "" : "s";
  if (family === "games") return n === 1 ? "Played your first game." : `Played ${n} games.`;
  if (family === "organised") return n === 1 ? "Organised a game that went ahead." : `Organised ${n} games that went ahead.`;
  if (family === "connections") return n === 1 ? "Made your first connection." : `Connected with ${n} players.`;
  return `Recorded ${n} confirmed result${s}.`;
}

function tiersFor(family: BadgeFamily): Badge[] {
  return THRESHOLDS[family].map((threshold) => ({
    id: `${family}-${threshold}`,
    family,
    threshold,
    title: badgeTitle(family, threshold),
    blurb: badgeBlurb(family, threshold),
  }));
}

// Turn the raw counts into per-family standings. Pure, so it's easy to check.
export function computeBadges(input: Record<BadgeFamily, number>): BadgeProgress[] {
  return (["games", "organised", "connections", "results"] as BadgeFamily[]).map((family) => {
    const value = input[family];
    const tiers = tiersFor(family);
    return {
      family,
      label: FAMILY_LABEL[family],
      value,
      earned: tiers.filter((t) => value >= t.threshold),
      next: tiers.find((t) => value < t.threshold) ?? null,
    };
  });
}

const isCancelled = (status: unknown) => String(status ?? "").trim().toLowerCase() === "cancelled";

// Games a player has played in and organised: ones that have happened and
// weren't cancelled. A failed read counts as nothing, so the profile still shows.
export async function getActivityCounts(userId: string): Promise<{ played: number; organised: number }> {
  const now = new Date().toISOString();
  const [{ data: mine }, { data: hosted }] = await Promise.all([
    supabase.from("game_players").select("game_id").eq("user_id", userId),
    supabase.from("games").select("id, status").eq("created_by", userId).lt("game_time", now),
  ]);
  const ids = [...new Set((mine ?? []).map((r) => String(r.game_id)))];
  let played = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await supabase.from("games").select("id, status").in("id", ids.slice(i, i + 100)).lt("game_time", now);
    played += (data ?? []).filter((g) => !isCancelled(g.status)).length;
  }
  const organised = (hosted ?? []).filter((g) => !isCancelled(g.status)).length;
  return { played, organised };
}
