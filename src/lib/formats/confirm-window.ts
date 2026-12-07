// Late score confirmations: a score can be confirmed (or disputed) for 48
// hours after the match. After that an unconfirmed result stays unconfirmed
// and never moves anyone's level. The database enforces the same rule
// (supabase/migrations/20261207140000_confirm_window.sql); this is the app's
// copy, so the screen can say so instead of offering a button that would fail.
//
// "After the match" means:
//   a game:           its start time plus its length (90 minutes if not set)
//   a social night:   when that match's round started
//   a tournament:     the later of the tournament's start and the match's
//                     creation (knockout rounds are drawn as earlier ones end)

export const CONFIRM_WINDOW_HOURS = 48;
const HOUR = 3_600_000;

export function gameMatchEnd(startsAt: string, durationMins: number | null | undefined): Date {
  return new Date(new Date(startsAt).getTime() + (durationMins ?? 90) * 60_000);
}

export function tournamentMatchTime(tournamentStartsAt: string, matchCreatedAt: string | null | undefined): Date {
  const a = new Date(tournamentStartsAt).getTime();
  const b = matchCreatedAt ? new Date(matchCreatedAt).getTime() : a;
  return new Date(Math.max(a, Number.isNaN(b) ? a : b));
}

export function confirmDeadline(matchTime: Date): Date {
  return new Date(matchTime.getTime() + CONFIRM_WINDOW_HOURS * HOUR);
}

/** True while a score can still be confirmed or disputed. */
export function canStillConfirm(matchTime: Date, now: Date = new Date()): boolean {
  if (Number.isNaN(matchTime.getTime())) return true; // unknown time: let the database decide
  return now.getTime() <= confirmDeadline(matchTime).getTime();
}

/** "Confirm by Sat 20:00" while open; null once closed. */
export function confirmByText(matchTime: Date, now: Date = new Date()): string | null {
  if (!canStillConfirm(matchTime, now)) return null;
  const d = confirmDeadline(matchTime);
  const f = new Intl.DateTimeFormat("en-IE", { timeZone: "Europe/Dublin", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  return `Confirm by ${f.format(d).replace(",", "")}`;
}

export const CONFIRM_CLOSED_TEXT =
  "Not confirmed in time. Scores can be confirmed for 48 hours after a match, so this result stays unconfirmed and doesn’t change anyone’s level.";
