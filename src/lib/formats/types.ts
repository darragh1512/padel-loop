// Shared shapes for social formats (Americano, Mexicano, leagues).
//
// Players are identified by a string id: an event player's id, whether they
// are on the app or a guest typed in by name. The maths never needs names.

/** One match on one court: team1 against team2, two players each. */
export type Match = {
  court: number; // 1, 2, 3…
  team1: [string, string];
  team2: [string, string];
  score1?: number | null; // points won by team1, once entered
  score2?: number | null;
};

/** One round: every court's match, and who sits this one out. */
export type Round = {
  matches: Match[];
  sittingOut: string[];
};
