// Counts from the rounds played so far: who has played how often, sat out how
// often, and with and against whom. The pairing maths and the tests use it.

import type { Round } from "./types.ts";

export type Tally = {
  played: Map<string, number>;
  satOut: Map<string, number>;
  partners: Map<string, Map<string, number>>;
  opponents: Map<string, Map<string, number>>;
  lastSatOut: Set<string>; // sat out in the most recent round
};

function bump(m: Map<string, Map<string, number>>, a: string, b: string) {
  let inner = m.get(a);
  if (!inner) m.set(a, (inner = new Map()));
  inner.set(b, (inner.get(b) ?? 0) + 1);
}
const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);

export function tally(rounds: Round[]): Tally {
  const t: Tally = { played: new Map(), satOut: new Map(), partners: new Map(), opponents: new Map(), lastSatOut: new Set() };
  for (const round of rounds) {
    for (const p of round.sittingOut) add(t.satOut, p);
    for (const { team1, team2 } of round.matches) {
      for (const [mine, theirs] of [[team1, team2], [team2, team1]] as const) {
        for (const p of mine) {
          add(t.played, p);
          for (const q of mine) if (q !== p) bump(t.partners, p, q);
          for (const q of theirs) bump(t.opponents, p, q);
        }
      }
    }
  }
  const last = rounds[rounds.length - 1];
  if (last) for (const p of last.sittingOut) t.lastSatOut.add(p);
  return t;
}

export const count = (m: Map<string, Map<string, number>>, a: string, b: string) => m.get(a)?.get(b) ?? 0;
