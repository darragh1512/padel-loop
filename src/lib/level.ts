// ── Padel Loop levels: one scale, 0.0 to 7.0 ───────────────────────────────
// Like Playtomic: every player has a level from 0 (never played) to 7 (pro),
// shown with one decimal. It's stored with two decimals so small moves add up.
//
// How a level moves (only COMPETITIVE games with 4 players and no guests):
//   expected = 1 / (1 + 10 ^ ((their pair's average − our pair's average) / 1.2))
//   change   = k × (1 if we won, 0 if we lost − expected)
//   k        = 0.30 for a brand-new player, sliding down to 0.06 once settled,
//              times 0.25 for a short social-night match (formats/competitive.ts)
// So a new player moves fast, a settled one slowly, and beating a stronger
// pair earns more than beating a weaker one. Your partner's level counts
// through your pair's average.
//
// Reliability (0–100%) says how settled a level is. It rises with every
// confirmed match, friendly or competitive: 100 × (1 − 0.9 ^ matches).
//
// THE SAME MATHS IS IN supabase/migrations/20261206100000_levels_0_to_7.sql
// (apply_result_level). Change both together; tests/sql/levels-check.mjs
// checks they agree.

export const LEVEL_MIN = 0;
export const LEVEL_MAX = 7;

const K_NEW = 0.3;
const K_SETTLED = 0.06;
const SPREAD = 1.2;

// Rounds to 2 decimals the way Postgres rounds numerics (halves away from
// zero), so the app and the database never disagree by a hundredth.
export function round2(n: number): number {
  const r = Math.round(Math.abs(n) * 100 + 1e-9) / 100;
  return n < 0 ? -r : r;
}

const clampLevel = (n: number) => Math.min(LEVEL_MAX, Math.max(LEVEL_MIN, n));

/** "3.5", or "Not set" when a player hasn't got a level yet. */
export function formatLevel(level: number | null | undefined): string {
  if (level == null || !Number.isFinite(level)) return "Not set";
  return (Math.round(level * 10) / 10).toFixed(1);
}

/** A game's range, e.g. "2.5–4.0". The full scale reads "All levels". */
export function formatLevelRange(min: number, max: number): string {
  if (min <= LEVEL_MIN && max >= LEVEL_MAX) return "All levels";
  return `${formatLevel(min)}–${formatLevel(max)}`;
}

/** A game's range as a label: "Level 2.5–4.0", or "All Levels" for 0–7. */
export function levelRangeLabel(min: number, max: number): string {
  const range = formatLevelRange(min, max);
  return range === "All levels" ? "All Levels" : `Level ${range}`;
}

/** How settled a level is, 0–100, from the number of confirmed matches. */
export function reliabilityFrom(matches: number): number {
  if (!(matches > 0)) return 0;
  return Math.min(100, Math.round(100 * (1 - Math.pow(0.9, matches))));
}

/** How far one match can move a level: 0.30 when new, 0.06 when settled. */
export function kFactor(reliability: number): number {
  const r = Math.min(100, Math.max(0, reliability));
  return K_NEW - (K_NEW - K_SETTLED) * (r / 100);
}

/** The chance our pair wins, from both pairs' average levels. */
export function expectedScore(teamAvg: number, oppAvg: number): number {
  return 1 / (1 + Math.pow(10, (oppAvg - teamAvg) / SPREAD));
}

/** One player's level change for one match, before keeping it within 0–7. */
export function levelChange(input: {
  reliability: number;
  teamAvg: number;
  oppAvg: number;
  won: boolean;
  competitive: boolean;
  /** 1 for a normal match; less for short ones (Americano, Mexicano: 0.25). */
  weight?: number;
}): number {
  if (!input.competitive) return 0;
  const k = kFactor(input.reliability) * (input.weight ?? 1);
  return round2(k * ((input.won ? 1 : 0) - expectedScore(input.teamAvg, input.oppAvg)));
}

/** A player's level and match count after one confirmed match. A short
 *  match (weight under 1) doesn't add a whole match: the database counts
 *  short ones separately and adds a match for every 4 of them. */
export function applyMatch(input: {
  level: number;
  matches: number;
  teamAvg: number;
  oppAvg: number;
  won: boolean;
  competitive: boolean;
  weight?: number;
}): { level: number; change: number; matches: number } {
  const raw = levelChange({ ...input, reliability: reliabilityFrom(input.matches) });
  const level = round2(clampLevel(input.level + raw));
  const whole = (input.weight ?? 1) >= 1;
  return { level, change: round2(level - input.level), matches: input.matches + (whole ? 1 : 0) };
}

// ── Starting level: the questionnaire ───────────────────────────────────────
// Six questions. Each answer is worth its position (first = 0 points).
// Level = 0.5 + 5 × points ÷ most points, so answers place someone between
// 0.5 and 5.5. Higher levels come from results, or from a Playtomic level.

export type Question = { id: string; question: string; options: string[] };

export const QUESTIONS: Question[] = [
  {
    id: "experience",
    question: "How long have you played padel?",
    options: ["I haven't yet", "Less than 6 months", "6 months to 2 years", "2 to 5 years", "More than 5 years"],
  },
  {
    id: "rackets",
    question: "Have you played other racket sports, like tennis or squash?",
    options: ["No", "Now and then", "Regularly, at a club", "Yes, in competitions"],
  },
  {
    id: "often",
    question: "How often do you play padel?",
    options: ["Less than once a month", "About once a month", "Every week", "Twice a week or more"],
  },
  {
    id: "rallies",
    question: "How are your rallies?",
    options: [
      "I'm still getting the ball over",
      "I can keep a slow rally going",
      "I'm steady at a medium pace",
      "I'm steady at pace and can change direction",
    ],
  },
  {
    id: "walls",
    question: "How do you get on with the back glass?",
    options: [
      "I try to hit the ball before it gets there",
      "I can return some balls off the back glass",
      "I'm comfortable off the back and side glass",
      "I use the glass to set up attacks",
    ],
  },
  {
    id: "net",
    question: "What do you do at the net?",
    options: [
      "I don't go to the net much",
      "Basic volleys",
      "Solid volleys and a bandeja",
      "Víbora and smashes that finish the point",
    ],
  },
];

const MOST_POINTS = QUESTIONS.reduce((sum, q) => sum + q.options.length - 1, 0);

/** Starting level from questionnaire answers (question id → option index). */
export function levelFromAnswers(answers: Record<string, number>): number {
  let points = 0;
  for (const q of QUESTIONS) {
    const a = answers[q.id];
    if (Number.isInteger(a) && a >= 0 && a < q.options.length) points += a;
  }
  return Math.round((0.5 + (5 * points) / MOST_POINTS) * 10) / 10;
}

/** A typed Playtomic level, or a plain reason it can't be used. */
export function parsePlaytomicLevel(raw: string): { value: number } | { error: string } {
  const text = raw.trim().replace(",", ".");
  const n = Number(text);
  if (!/^\d(\.\d{1,2})?$/.test(text) || !Number.isFinite(n) || n < LEVEL_MIN || n > LEVEL_MAX) {
    return { error: "Enter your Playtomic level as a number from 0 to 7, like 3.5." };
  }
  return { value: round2(n) };
}

// ── Bands, filters and the old scale ────────────────────────────────────────

export type LevelBand = "Beginner" | "Intermediate" | "Advanced";

/** The word band a level falls in: under 2.5, 2.5 to 4, 4 and up. */
export function levelBand(level: number): LevelBand {
  if (level < 2.5) return "Beginner";
  if (level < 4) return "Intermediate";
  return "Advanced";
}

/** Each band's range, used when converting old games and for filters. */
export const BAND_RANGES: Record<LevelBand, [number, number]> = {
  Beginner: [0.5, 2.5],
  Intermediate: [2.5, 4.0],
  Advanced: [4.0, 7.0],
};

/** Does a game suit this level? Inside its range, or within half a level. */
export function gameFitsLevel(game: { levelMin: number; levelMax: number }, level: number | null | undefined): boolean {
  if (level == null) return true;
  return level >= game.levelMin - 0.5 && level <= game.levelMax + 0.5;
}

/** Old five-word levels to the 0–7 scale (used once, by the migration). */
export function oldSkillToLevel(word: string | null | undefined): number | null {
  switch ((word ?? "").trim().toLowerCase()) {
    case "beginner": return 1.5;
    case "improver": return 2.5;
    case "intermediate": return 3.5;
    case "advanced": return 4.5;
    case "pro": return 5.5;
    default: return null;
  }
}

/** Old 800–1200 Elo to the 0–7 scale: 1000 is 3.5, every 100 points is one level. */
export function oldRatingToLevel(elo: number): number {
  return round2(clampLevel(3.5 + (elo - 1000) / 100));
}

/** Old game bands (by word) to a 0–7 range. Unknown reads as all levels. */
export function oldGameBand(word: string | null | undefined): [number, number] {
  switch ((word ?? "").trim().toLowerCase()) {
    case "beginner":
    case "improver":
      return BAND_RANGES.Beginner;
    case "intermediate":
      return BAND_RANGES.Intermediate;
    case "advanced":
    case "pro":
      return BAND_RANGES.Advanced;
    default:
      return [LEVEL_MIN, LEVEL_MAX];
  }
}

/** The old skill_level word, still written so older app versions keep working. */
export function skillWordForLevel(level: number): string {
  if (level < 2) return "Beginner";
  if (level < 3) return "Improver";
  if (level < 4) return "Intermediate";
  if (level < 5) return "Advanced";
  return "Pro";
}

/** A level from the database (numeric columns can arrive as strings). */
export function readLevel(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= LEVEL_MIN && n <= LEVEL_MAX ? n : null;
}

/** "Level 3.5" for lists, or null when there's no level to show. */
export function levelLabel(value: unknown): string | null {
  const n = readLevel(value);
  return n == null ? null : `Level ${formatLevel(n)}`;
}
