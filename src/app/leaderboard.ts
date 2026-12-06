// This file builds the LEADERBOARD — every player ranked by their earned
// rating (or by wins), with their confirmed-match record. Reads use the
// shared Supabase client and the repo's usual manual-join style: a few
// bounded queries, aggregated here in the browser — no per-player loops.
//
// Only CONFIRMED results count (same rule as profile stats and ratings);
// pending and disputed results don't exist as far as this board is concerned.

import { oldRatingToLevel, readLevel } from "@/lib/level";
import { fetchAllRows } from "@/lib/fetchAll";
import { supabase } from "@/lib/supabaseClient";

// How many confirmed matches a player needs before they get a rank. Players
// below the bar still appear, in the "needs more matches" list.
export const RANKED_MIN_MATCHES = 3;

// One player's line on the board.
export type LeaderboardRow = {
  id: string;
  name: string | null;
  avatar_url: string | null;
  home_club: string | null;
  level: number | null; // 0–7; null when the player has no level yet
  played: number; // confirmed matches only
  won: number;
};

export async function getLeaderboard(): Promise<LeaderboardRow[]> {
  // 1. Every profile — the board lists everyone, ranked or not.
  // profiles.rating only exists once the ratings migration has been run, and
  // migrations here are applied by hand. Asking for a column that doesn't
  // exist fails the WHOLE query (an empty leaderboard, not just a missing
  // number), so fall back to the columns that have always been there and
  // treat rating as unset. The board then ranks on wins until the migration
  // lands, and picks up ratings automatically afterwards.
  // Every read below goes page by page (fetchAllRows), because Supabase returns
  // at most 1,000 rows per request: each match uses 4 participant rows, so a
  // single request undercounted everyone after about 250 matches.
  const BASE_COLUMNS = "id, name, avatar_url, home_club";
  const readProfiles = (columns: string) =>
    fetchAllRows((from, to) =>
      supabase.from("profiles").select(columns).order("id").range(from, to),
    );

  // The 0–7 level once the levels change is applied; before that the old Elo
  // rating, converted the way the migration converts it; failing both, none.
  let profiles: Record<string, unknown>[];
  let levelOf: (pr: Record<string, unknown>) => number | null;
  try {
    profiles = await readProfiles(`${BASE_COLUMNS}, level`);
    levelOf = (pr) => readLevel(pr.level);
  } catch {
    try {
      profiles = await readProfiles(`${BASE_COLUMNS}, rating`);
      levelOf = (pr) => (pr.rating == null ? null : oldRatingToLevel(Number(pr.rating)));
    } catch {
      profiles = await readProfiles(BASE_COLUMNS);
      levelOf = () => null;
    }
  }

  if (profiles.length === 0) return [];

  // 2. Every confirmed result's winner, and 3. who played on which team.
  // A failed page throws: without these every player would look like they'd
  // played nothing.
  // Results from games with guests and 2-player games are left out: they show
  // in each player's history but never count here (counts_for_rating = false).
  // select("*") still works before that column exists, when every result counts.
  const [allResults, parts] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from("match_results")
        .select("*")
        .eq("status", "confirmed")
        .order("id")
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from("match_result_participants")
        .select("result_id, user_id, team")
        .order("result_id")
        .order("user_id")
        .range(from, to),
    ),
  ]);

  const results = allResults.filter((r) => r.counts_for_rating !== false);

  const winnerByResult = new Map<string, number | null>();
  for (const r of results) {
    winnerByResult.set(String(r.id), r.winning_team as number | null);
  }

  const played = new Map<string, number>();
  const won = new Map<string, number>();
  for (const p of parts) {
    const key = String(p.result_id);
    if (!winnerByResult.has(key)) continue; // not confirmed — doesn't count
    const uid = p.user_id as string;
    played.set(uid, (played.get(uid) ?? 0) + 1);
    if (winnerByResult.get(key) === (p.team as number)) {
      won.set(uid, (won.get(uid) ?? 0) + 1);
    }
  }

  return profiles.map((pr) => ({
    id: pr.id as string,
    name: (pr.name as string | null) ?? null,
    avatar_url: (pr.avatar_url as string | null) ?? null,
    home_club: (pr.home_club as string | null) ?? null,
    level: levelOf(pr),
    played: played.get(pr.id as string) ?? 0,
    won: won.get(pr.id as string) ?? 0,
  }));
}
