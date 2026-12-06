// Ladders: a ranked list where you climb by beating people above you.
//
//   - You can challenge someone up to 3 places above you.
//   - If the challenger wins, they take the higher place and everyone from
//     there down to the challenger's old place moves down one.
//   - A challenge not accepted in time (or declined) counts as a win for the
//     challenger.
//   - Someone who hasn't played for a while drops one place.
// The database does the same moves (20261206130000_leagues_ladders.sql); this
// copy shows the result on screen and is what the tests check.

export const CHALLENGE_REACH = 3;

/** order: top of the ladder first. */
export function canChallenge(order: string[], challenger: string, defender: string): boolean {
  const c = order.indexOf(challenger);
  const d = order.indexOf(defender);
  return c >= 0 && d >= 0 && d < c && c - d <= CHALLENGE_REACH;
}

export function applyChallengeResult(order: string[], challenger: string, defender: string, challengerWon: boolean): string[] {
  const c = order.indexOf(challenger);
  const d = order.indexOf(defender);
  if (!challengerWon || c < 0 || d < 0 || d > c) return [...order];
  const next = [...order];
  next.splice(c, 1);
  next.splice(d, 0, challenger);
  return next;
}

/** Each inactive player swaps with the active player just below them,
 *  working up from the bottom; the bottom player can't drop. */
export function inactivityDrops(order: string[], inactive: Set<string>): string[] {
  const next = [...order];
  for (let i = next.length - 2; i >= 0; i--) {
    if (!inactive.has(next[i])) continue;
    let j = i;
    while (j + 1 < next.length && inactive.has(next[j + 1])) j++;
    if (j + 1 >= next.length) continue; // only inactive players below: nothing to swap with
    // The active player below the inactive block moves above it.
    const [up] = next.splice(j + 1, 1);
    next.splice(i, 0, up);
  }
  return next;
}
