// Mexicano: the first round is random or by level; after that each court gets
// four players next to each other in the standings, 1st and 3rd against 2nd
// and 4th, so matches stay close all night.
//
// Sit-outs follow the same rule as Americano (played most sit first, then sat
// least, never twice running while others haven't).

import { chooseSitOuts, courtsInUse } from "./americano.ts";
import { seededRandom, shuffle } from "./rng.ts";
import { standings } from "./standings.ts";
import { tally } from "./tally.ts";
import type { Match, Round } from "./types.ts";

export type MexicanoStart = { start: "random" } | { start: "level"; levels: Map<string, number | null> };

export function nextMexicanoRound(players: string[], courts: number, history: Round[], first: MexicanoStart, seed: number): Round {
  if (courts < 1) throw new Error("Mexicano needs at least one court");
  if (players.length < 4) throw new Error("Mexicano needs at least 4 players");
  const random = seededRandom(seed);
  const t = tally(history);
  const playing = 4 * courtsInUse(players.length, courts);
  const sittingOut = chooseSitOuts(players, playing, t, random);
  const here = players.filter((p) => !sittingOut.includes(p));

  let order: string[];
  const anyScores = history.some((r) => r.matches.some((m) => m.score1 != null && m.score2 != null));
  if (anyScores) {
    const rank = new Map(standings(players, history).map((s, i) => [s.id, i]));
    order = [...here].sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0));
  } else if (first.start === "level") {
    // Strongest first; players without a level go last, in a random order.
    const lv = (p: string) => first.levels.get(p) ?? -1;
    order = shuffle(here, random).sort((a, b) => lv(b) - lv(a));
  } else {
    order = shuffle(here, random);
  }

  const matches: Match[] = [];
  for (let i = 0; i < order.length; i += 4) {
    const [a, b, c, d] = order.slice(i, i + 4);
    matches.push({ court: i / 4 + 1, team1: [a, c], team2: [b, d] });
  }
  return { matches, sittingOut: players.filter((p) => sittingOut.includes(p)) };
}
