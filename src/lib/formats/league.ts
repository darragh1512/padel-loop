// Friend leagues: fixtures and the table.
//
// Fixed pairs: every pair plays every other pair once (the "circle" method),
// at most one match a week each; with an odd number one pair rests each week.
// Individual players: each week is drawn like an Americano round, so partners
// rotate and nobody plays twice in a week.
//
// The table counts only played fixtures: 3 points a win, game difference next.

import { nextAmericanoRound } from "./americano.ts";
import type { Round } from "./types.ts";

export const POINTS_FOR_WIN = 3;

/** Week by week, the [home, away] pairs. */
export function pairsFixtures(entrants: string[]): [string, string][][] {
  const list: (string | null)[] = [...entrants];
  if (list.length < 2) return [];
  if (list.length % 2 === 1) list.push(null); // a rest week
  const n = list.length;
  const weeks: [string, string][][] = [];
  for (let w = 0; w < n - 1; w++) {
    const week: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a && b) week.push(w % 2 === 0 ? [a, b] : [b, a]);
    }
    weeks.push(week);
    // Keep the first fixed; turn the rest one step.
    list.splice(1, 0, list.pop()!);
  }
  return weeks;
}

export type IndividualFixture = { team1: [string, string]; team2: [string, string] };

/** One match per four players a week, partners rotating as in Americano. */
export function individualFixtures(players: string[], weeks: number, seed: number): IndividualFixture[][] {
  if (players.length < 4) return [];
  const courts = Math.floor(players.length / 4);
  const history: Round[] = [];
  for (let w = 0; w < weeks; w++) history.push(nextAmericanoRound(players, courts, history, seed + w));
  return history.map((r) => r.matches.map((m) => ({ team1: m.team1, team2: m.team2 })));
}

export type PlayedFixture = { home: string[]; away: string[]; homeGames: number | null; awayGames: number | null };
export type LeagueRow = { id: string; rank: number; played: number; won: number; lost: number; points: number; diff: number };

export function leagueTable(entrants: string[], fixtures: PlayedFixture[]): LeagueRow[] {
  const rows = new Map(entrants.map((id) => [id, { id, rank: 0, played: 0, won: 0, lost: 0, points: 0, diff: 0 }]));
  for (const f of fixtures) {
    if (f.homeGames == null || f.awayGames == null || f.homeGames === f.awayGames) continue;
    for (const [side, mine, theirs] of [[f.home, f.homeGames, f.awayGames], [f.away, f.awayGames, f.homeGames]] as const) {
      for (const id of side) {
        const r = rows.get(id);
        if (!r) continue;
        r.played++;
        r.diff += mine - theirs;
        if (mine > theirs) {
          r.won++;
          r.points += POINTS_FOR_WIN;
        } else r.lost++;
      }
    }
  }
  const list = [...rows.values()];
  const cmp = (a: LeagueRow, b: LeagueRow) => b.points - a.points || b.diff - a.diff || b.won - a.won;
  list.sort((a, b) => cmp(a, b) || a.played - b.played || (a.id < b.id ? -1 : 1));
  list.forEach((r, i) => (r.rank = i > 0 && cmp(list[i - 1], r) === 0 ? list[i - 1].rank : i + 1));
  return list;
}
