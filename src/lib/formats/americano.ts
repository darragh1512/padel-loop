// Americano: everyone partners as many different people as possible.
//
// Each round is drawn from the rounds already played, so drop-outs and late
// joiners just change who's in `players` for the next round:
//   1. Who sits out: when the players don't fill every court, the people who
//      have played most sit out (so a late joiner plays straight away), then
//      whoever has sat out least, and not the same people two rounds running.
//   2. Who plays with whom: of many shuffles, keep the arrangement with the
//      fewest repeated partners, then the fewest repeated opponents, improved
//      by swapping players until no swap helps.
// The same inputs and seed always give the same round.

import { seededRandom, shuffle } from "./rng.ts";
import { count, tally, type Tally } from "./tally.ts";
import type { Match, Round } from "./types.ts";

/** Courts used in a round: one per four players, up to the courts booked. */
export function courtsInUse(players: number, courts: number): number {
  return Math.max(0, Math.min(courts, Math.floor(players / 4)));
}

/** Who sits out the next round. Exported for Mexicano, which shares the rule. */
export function chooseSitOuts(players: string[], playing: number, t: Tally, random: () => number): string[] {
  const sitters = players.length - playing;
  if (sitters <= 0) return [];
  const order = shuffle(players, random).sort(
    (a, b) =>
      (t.played.get(b) ?? 0) - (t.played.get(a) ?? 0) || // played most sit first
      (t.satOut.get(a) ?? 0) - (t.satOut.get(b) ?? 0) || // then sat least
      Number(t.lastSatOut.has(a)) - Number(t.lastSatOut.has(b)), // not twice in a row
  );
  return order.slice(0, sitters);
}

// How much we dislike an arrangement. A repeated partner costs far more than a
// repeated opponent; squares spread repeats out rather than piling them on one
// pair.
const PARTNER = 1000;
const OPPONENT = 10;
function groupCost(g: string[], t: Tally): number {
  const [a, b, c, d] = g;
  const pc = count(t.partners, a, b) + 1;
  const pd = count(t.partners, c, d) + 1;
  let cost = PARTNER * (pc * pc + pd * pd);
  for (const x of [a, b]) for (const y of [c, d]) {
    const o = count(t.opponents, x, y) + 1;
    cost += OPPONENT * o * o;
  }
  return cost;
}

function arrangementCost(order: string[], t: Tally): number {
  let cost = 0;
  for (let i = 0; i < order.length; i += 4) cost += groupCost(order.slice(i, i + 4), t);
  return cost;
}

function improve(order: string[], t: Tally): { order: string[]; cost: number } {
  const cur = [...order];
  const groups = cur.length / 4;
  const costs = Array.from({ length: groups }, (_, g) => groupCost(cur.slice(4 * g, 4 * g + 4), t));
  let better = true;
  while (better) {
    better = false;
    for (let i = 0; i < cur.length; i++) {
      for (let j = i + 1; j < cur.length; j++) {
        const gi = i >> 2, gj = j >> 2;
        // Swapping teammates changes nothing.
        if (gi === gj && (i >> 1) === (j >> 1)) continue;
        [cur[i], cur[j]] = [cur[j], cur[i]];
        const ci = groupCost(cur.slice(4 * gi, 4 * gi + 4), t);
        const cj = gi === gj ? ci : groupCost(cur.slice(4 * gj, 4 * gj + 4), t);
        const before = costs[gi] + (gi === gj ? 0 : costs[gj]);
        const after = ci + (gi === gj ? 0 : cj);
        if (after < before) {
          costs[gi] = ci;
          if (gi !== gj) costs[gj] = cj;
          better = true;
        } else {
          [cur[i], cur[j]] = [cur[j], cur[i]];
        }
      }
    }
  }
  return { order: cur, cost: costs.reduce((s, c) => s + c, 0) };
}

export function toMatches(order: string[]): Match[] {
  const matches: Match[] = [];
  for (let i = 0; i < order.length; i += 4) {
    matches.push({ court: i / 4 + 1, team1: [order[i], order[i + 1]], team2: [order[i + 2], order[i + 3]] });
  }
  return matches;
}

function bestRound(players: string[], playing: number, t: Tally, random: () => number, sitterChoices: number, tries: number) {
  let best: { order: string[]; cost: number; sittingOut: string[] } | null = null;
  const options: { order: string[]; cost: number; sittingOut: string[] }[] = [];
  for (let s = 0; s < sitterChoices; s++) {
    const sittingOut = chooseSitOuts(players, playing, t, random);
    const here = players.filter((p) => !sittingOut.includes(p));
    let mine: { order: string[]; cost: number } | null = null;
    for (let i = 0; i < tries; i++) {
      const tried = improve(shuffle(here, random), t);
      if (!mine || tried.cost < mine.cost) mine = tried;
    }
    const option = { ...mine!, sittingOut };
    options.push(option);
    if (!best || option.cost < best.cost) best = option;
  }
  return { best: best!, options };
}

export function nextAmericanoRound(players: string[], courts: number, history: Round[], seed: number): Round {
  if (courts < 1) throw new Error("Americano needs at least one court");
  if (players.length < 4) throw new Error("Americano needs at least 4 players");
  const random = seededRandom(seed);
  const t = tally(history);
  const playing = 4 * courtsInUse(players.length, courts);
  const sitting = players.length - playing;
  const tries = playing <= 8 ? 12 : 24;
  // When several people are equally due a rest, try different choices of who
  // sits. In small groups, also look one round ahead: a round that looks best
  // now can leave nobody fresh to partner next time.
  const { best, options } = bestRound(players, playing, t, random, sitting > 0 ? 8 : 1, tries);
  let chosen = best;
  if (sitting > 0 && players.length <= 16) {
    let bestScore = Infinity;
    for (const option of options) {
      const after = tally([...history, { matches: toMatches(option.order), sittingOut: option.sittingOut }]);
      const next = bestRound(players, playing, after, random, 4, 4).best.cost;
      const score = option.cost + next;
      if (score < bestScore) {
        bestScore = score;
        chosen = option;
      }
    }
  }
  return { matches: toMatches(chosen.order), sittingOut: players.filter((p) => chosen.sittingOut.includes(p)) };
}

export { arrangementCost };
