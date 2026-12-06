// The live leaderboard for a social night: points won, then matches won, then
// point difference. Matches without a score yet don't count. Players level on
// all three share a rank.

import type { Round } from "./types.ts";

export type Standing = {
  id: string;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  pointsFor: number;
  pointsAgainst: number;
  diff: number;
};

const scored = (s: number | null | undefined): s is number => typeof s === "number" && Number.isFinite(s);

export function standings(players: string[], rounds: Round[]): Standing[] {
  const rows = new Map<string, Standing>();
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) rows.set(id, (r = { id, rank: 0, played: 0, won: 0, drawn: 0, lost: 0, pointsFor: 0, pointsAgainst: 0, diff: 0 }));
    return r;
  };
  for (const p of players) row(p);
  for (const round of rounds) {
    for (const m of round.matches) {
      if (!scored(m.score1) || !scored(m.score2)) continue;
      for (const [team, mine, theirs] of [[m.team1, m.score1, m.score2], [m.team2, m.score2, m.score1]] as const) {
        for (const p of team) {
          const r = row(p);
          r.played++;
          r.pointsFor += mine;
          r.pointsAgainst += theirs;
          if (mine > theirs) r.won++;
          else if (mine === theirs) r.drawn++;
          else r.lost++;
        }
      }
    }
  }
  const list = [...rows.values()].map((r) => ({ ...r, diff: r.pointsFor - r.pointsAgainst }));
  const cmp = (a: Standing, b: Standing) => b.pointsFor - a.pointsFor || b.won - a.won || b.diff - a.diff;
  list.sort((a, b) => cmp(a, b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  list.forEach((r, i) => {
    r.rank = i > 0 && cmp(list[i - 1], r) === 0 ? list[i - 1].rank : i + 1;
  });
  return list;
}
