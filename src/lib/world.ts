// Social or Competitive: which world something belongs to, and the small
// rules the Social look prints on its tickets. Pure functions, no imports from
// the app, so the unit tests can run them directly (tests/unit/world.test.mjs).

export type World = "social" | "competitive";
export const DEFAULT_WORLD: World = "social"; // new players start on Social

/** Friendly games, social nights and friendly leagues and ladders are Social;
 *  competitive games, tournaments and competitive leagues and ladders are
 *  Competitive. A competitive social night is still Social (the format is the
 *  social part) and carries a floodlit badge instead. */
export function worldOf(item:
  | { kind: "game"; isCompetitive: boolean }
  | { kind: "night" }
  | { kind: "tournament" }
  | { kind: "league" | "ladder"; playType: "friendly" | "competitive" }): World {
  switch (item.kind) {
    case "game":
      return item.isCompetitive ? "competitive" : "social";
    case "night":
      return "social";
    case "tournament":
      return "competitive";
    default:
      return item.playType === "competitive" ? "competitive" : "social";
  }
}

/** The page's look for a league or ladder: its own setting. Before the
 *  database change adds the column, every one reads as Competitive, as they
 *  always have. */
export function readPlayType(value: unknown): "friendly" | "competitive" {
  return value === "friendly" ? "friendly" : "competitive";
}

/** A ticket's printed number, from the game's id: "Nº 0412". */
export function ticketNo(id: string | number): string {
  const digits = String(id).replace(/\D/g, "");
  return `Nº ${digits.padStart(4, "0").slice(-6)}`;
}

export type StampWord = "FULL" | "LAST SPOT" | "TONIGHT" | "RESULT IN" | "CONFIRMED" | "LIVE";

/** The one stamp a ticket in a list carries, if any. Full beats last spot
 *  beats tonight: a stamp says the most useful thing, never two at once. */
export function ticketStamp(input: { open: number; closed?: boolean; startsAt: string; now: Date; live?: boolean }): StampWord | null {
  if (input.live) return "LIVE";
  if (input.closed || input.open <= 0) return "FULL";
  if (input.open === 1) return "LAST SPOT";
  if (sameDublinDay(input.startsAt, input.now)) return "TONIGHT";
  return null;
}

function dublinKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
function sameDublinDay(iso: string, now: Date): boolean {
  const d = new Date(iso);
  return !Number.isNaN(d.getTime()) && dublinKey(d) === dublinKey(now);
}

/** The ticket's band: ["TONIGHT", "19:30", "FRI 11 DEC"]. "Tonight" only for
 *  today after 5 pm; "Today" earlier; "Tomorrow"; otherwise the weekday. */
export function ticketBand(iso: string, now: Date): [string, string, string] {
  const d = new Date(iso);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IE", { timeZone: "Europe/Dublin", ...o }).format(d);
  const time = f({ hour: "2-digit", minute: "2-digit", hour12: false });
  const date = `${f({ weekday: "short" })} ${f({ day: "numeric" })} ${f({ month: "short" })}`.toUpperCase();
  const today = dublinKey(d) === dublinKey(now);
  const tomorrow = dublinKey(d) === dublinKey(new Date(now.getTime() + 86_400_000));
  const hour = Number(time.slice(0, 2));
  const day = today ? (hour >= 17 ? "TONIGHT" : "TODAY") : tomorrow ? "TOMORROW" : f({ weekday: "short" }).toUpperCase();
  return [day, time, date];
}

export type TapeItem = { strong: string; rest: string };

/** The marquee tape over the Social list, from real data only:
 *  "3 games tonight", "Americano Friday at House of Padel · 5 spots",
 *  "1 spot left at Druid Padel Kimmage 19:30". Nothing invented: with no
 *  games and no nights, there's no tape. */
export function tapeItems(
  games: { venue: string; startsAt: string; open: number; isCompetitive: boolean; closed?: boolean }[],
  nights: { title: string; venue: string; startsAt: string; open: number; live?: boolean; round?: number }[],
  now: Date,
): TapeItem[] {
  const out: TapeItem[] = [];
  const social = games.filter((g) => !g.isCompetitive && !g.closed && new Date(g.startsAt) >= now);
  const tonight = social.filter((g) => sameDublinDay(g.startsAt, now));
  if (tonight.length > 0) out.push({ strong: `${tonight.length} ${tonight.length === 1 ? "game" : "games"}`, rest: " tonight" });
  for (const n of nights.slice(0, 2)) {
    if (n.live) out.push({ strong: n.title, rest: ` live at ${n.venue}${n.round ? ` · round ${n.round}` : ""}` });
    else out.push({ strong: n.title, rest: ` at ${n.venue}${n.open > 0 ? ` · ${n.open} ${n.open === 1 ? "spot" : "spots"}` : " · full"}` });
  }
  const last = social.filter((g) => g.open === 1).slice(0, 2);
  for (const g of last) out.push({ strong: "1 spot left", rest: ` at ${g.venue} ${clock(g.startsAt)}` });
  const open = social.filter((g) => g.open > 1 && !sameDublinDay(g.startsAt, now)).slice(0, 1);
  for (const g of open) out.push({ strong: `${weekday(g.startsAt)} ${clock(g.startsAt)}`, rest: ` ${g.venue} · ${g.open} open` });
  return out;
}
const clock = (iso: string) => new Intl.DateTimeFormat("en-IE", { timeZone: "Europe/Dublin", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
const weekday = (iso: string) => new Intl.DateTimeFormat("en-IE", { timeZone: "Europe/Dublin", weekday: "short" }).format(new Date(iso));

/** Splits a list into this world's things first and the other world's after. */
export function splitByWorld<T>(items: T[], world: World, of: (t: T) => World): { first: T[]; also: T[] } {
  const first: T[] = [];
  const also: T[] = [];
  for (const t of items) (of(t) === world ? first : also).push(t);
  return { first, also };
}

// ── Remembering each player's choice ─────────────────────────────────────────
// Kept on the phone: { last: <user id or "">, worlds: { <user id>: "social" } }.
// The "last" player's choice is applied before the first paint (a tiny script
// in the page head), so Home never flashes the wrong world.

export const WORLD_KEY = "pl-world";
export type WorldStore = { last: string; worlds: Record<string, World> };

export function readWorldStore(raw: string | null): WorldStore {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (v && typeof v === "object" && v.worlds && typeof v.worlds === "object") {
      const worlds: Record<string, World> = {};
      for (const [k, w] of Object.entries(v.worlds)) if (w === "social" || w === "competitive") worlds[k] = w;
      return { last: typeof v.last === "string" ? v.last : "", worlds };
    }
  } catch {
    // a broken value reads as nothing saved
  }
  return { last: "", worlds: {} };
}

export function worldFor(store: WorldStore, userId: string | null): World {
  return store.worlds[userId ?? ""] ?? DEFAULT_WORLD;
}

export function withWorld(store: WorldStore, userId: string | null, world: World): WorldStore {
  const key = userId ?? "";
  return { last: key, worlds: { ...store.worlds, [key]: world } };
}

/** Runs in the page head before anything paints (layout.tsx). Only on Home
 *  and Discover, the two screens with the switch. Kept tiny and defensive. */
export const WORLD_PREPAINT = `(function(){try{var p=location.pathname;if(p!=="/"&&p!=="/discover")return;var s=JSON.parse(localStorage.getItem("${WORLD_KEY}")||"null");var w=s&&s.worlds&&s.worlds[s.last||""];document.documentElement.dataset.mode=w==="competitive"?"competitive":"social";}catch(e){document.documentElement.dataset.mode="social";}})();`;
