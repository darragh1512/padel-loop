// Competitive social nights and tournaments: when a match moves levels.
//
// The rule is the one normal games use (submit_result_entry): every player on
// court enters the score, and only when all four have entered the SAME score
// is it confirmed. Any difference makes it disputed, and a disputed match
// never moves a level. A match with a guest (someone not on the app) never
// counts at all.
//
// Short matches count for less. An Americano or Mexicano match is one game to
// 16–32 points (or 10–15 minutes); a normal match is two or three sets, well
// over 100 points. Fewer points means luck decides more, so one short match
// tells us about a quarter as much: its level change is multiplied by 0.25,
// and four of them add one match towards reliability.
//
// THE SAME RULES ARE IN supabase/migrations/20261207100000_competitive_formats.sql
// (event_level_check, tournament_level_check, apply_format_level). Change
// both together; tests/sql/competitive-check.mjs checks they agree.

export const SHORT_MATCH_WEIGHT = 0.25;
/** How many short matches add up to one match for reliability. */
export const SHORT_MATCHES_PER_MATCH = 4;

export type MatchKind = "americano" | "mexicano" | "tournament";

export function matchWeight(kind: MatchKind): number {
  return kind === "tournament" ? 1 : SHORT_MATCH_WEIGHT;
}

export type LevelState = "unrated" | "waiting" | "confirmed" | "disputed" | "draw";
export type ScoreEntry = { userId: string; score1: number; score2: number };

/**
 * Where a competitive match stands.
 *   players: the app user behind each of the four places (null for a guest).
 *   entries: the scores entered by people; only the four players' count.
 */
export function confirmationState(players: (string | null)[], entries: ScoreEntry[]): LevelState {
  const ids = players.filter((p): p is string => !!p);
  if (players.length !== 4 || ids.length !== 4 || new Set(ids).size !== 4) return "unrated";
  const mine = entries.filter((e) => ids.includes(e.userId));
  const byPlayer = new Map(mine.map((e) => [e.userId, e]));
  if (byPlayer.size < 4) return "waiting";
  const scores = new Set([...byPlayer.values()].map((e) => `${e.score1}-${e.score2}`));
  if (scores.size > 1) return "disputed";
  const [only] = byPlayer.values();
  return only.score1 === only.score2 ? "draw" : "confirmed";
}

/** Plain words for each state, shown on the court or match card. */
export const LEVEL_STATE_TEXT: Record<LevelState, string> = {
  unrated: "A guest is playing, so this match doesn’t change levels.",
  waiting: "Counts for levels once all four players confirm the score.",
  confirmed: "Confirmed by all four. Levels updated.",
  disputed: "The four scores didn’t match, so this match won’t change levels.",
  draw: "A draw: levels don’t change.",
};
