// Tournaments for pairs: seeding, knockout brackets, group stages.
//
//   Seeding: by the pair's level, strongest first (pairs without a level last).
//   Knockout: the standard bracket (1 v 16, 8 v 9, …), so seeds 1 and 2 can
//     only meet in the final. When the pairs don't fill a power of two, the
//     top seeds get byes into round 2.
//   Groups: "snake" seeding (1 A, 2 B, 3 C, 4 C, 5 B, 6 A …) so groups are
//     even; everyone plays everyone in their group. The top two of each group
//     go through, and a group winner meets a runner-up from another group.

import { pairsFixtures } from "./league.ts";

export type KoMatch = { a: string | null; b: string | null }; // b null = a bye

export function seedOrder(entries: { id: string; level: number | null }[]): string[] {
  return [...entries]
    .sort((x, y) => (y.level ?? -1) - (x.level ?? -1) || (x.id < y.id ? -1 : 1))
    .map((e) => e.id);
}

export function bracketSize(n: number): number {
  let size = 2;
  while (size < n) size *= 2;
  return size;
}

/** Seed numbers (1-based) in bracket order: [1, 8, 4, 5, 2, 7, 3, 6] for 8. */
function bracketPositions(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

/** Round 1 of a knockout from seeds (best first). */
export function knockoutDraw(seeds: string[]): KoMatch[] {
  const size = bracketSize(Math.max(2, seeds.length));
  const pos = bracketPositions(size);
  const at = (seed: number) => seeds[seed - 1] ?? null;
  const out: KoMatch[] = [];
  for (let i = 0; i < size; i += 2) {
    const x = at(pos[i]);
    const y = at(pos[i + 1]);
    out.push(x === null ? { a: y, b: null } : { a: x, b: y });
  }
  return out;
}

/** Plays a bracket through with a rule for who wins (for tests and previews). */
export function playKnockout(round1: KoMatch[], winner: (a: string, b: string) => string): KoMatch[][] {
  const rounds: KoMatch[][] = [round1];
  let cur = round1;
  while (cur.length > 1) {
    const next: KoMatch[] = [];
    for (let i = 0; i < cur.length; i += 2) {
      const w = (m: KoMatch) => (m.b === null ? m.a : m.a === null ? m.b : winner(m.a, m.b));
      next.push({ a: w(cur[i]), b: w(cur[i + 1]) });
    }
    rounds.push(next);
    cur = next;
  }
  return rounds;
}

export type Group = { entries: string[]; matches: { a: string; b: string }[] };

export function groupDraw(seeds: string[], groupCount: number): Group[] {
  const groups: Group[] = Array.from({ length: groupCount }, () => ({ entries: [], matches: [] }));
  seeds.forEach((s, i) => {
    const lap = Math.floor(i / groupCount);
    const k = i % groupCount;
    groups[lap % 2 === 0 ? k : groupCount - 1 - k].entries.push(s);
  });
  for (const g of groups) g.matches = pairsFixtures(g.entries).flat().map(([a, b]) => ({ a, b }));
  return groups;
}

export type GroupRow = { id: string; played: number; won: number; lost: number; gamesFor: number; gamesAgainst: number; diff: number };

export function groupStandings(entries: string[], results: { a: string; b: string; scoreA: number | null; scoreB: number | null }[]): GroupRow[] {
  const rows = new Map(entries.map((id) => [id, { id, played: 0, won: 0, lost: 0, gamesFor: 0, gamesAgainst: 0, diff: 0 }]));
  for (const r of results) {
    if (r.scoreA == null || r.scoreB == null) continue;
    for (const [me, mine, theirs] of [[r.a, r.scoreA, r.scoreB], [r.b, r.scoreB, r.scoreA]] as const) {
      const row = rows.get(me);
      if (!row) continue;
      row.played++;
      row.gamesFor += mine;
      row.gamesAgainst += theirs;
      if (mine > theirs) row.won++;
      else row.lost++;
    }
  }
  return [...rows.values()]
    .map((r) => ({ ...r, diff: r.gamesFor - r.gamesAgainst }))
    .sort((x, y) => y.won - x.won || y.diff - x.diff || y.gamesFor - x.gamesFor || entries.indexOf(x.id) - entries.indexOf(y.id));
}

/** Round 1 of the knockout after groups: winners are the top seeds, and each
 *  winner meets the runner-up of the next group along. */
export function knockoutFromGroups(winners: string[], runnersUp: string[]): KoMatch[] {
  const g = winners.length;
  const list: string[] = new Array(2 * g);
  winners.forEach((w, i) => (list[i] = w));
  for (let i = 0; i < g; i++) list[2 * g - 1 - i] = runnersUp[(i + 1) % g];
  return knockoutDraw(list);
}
