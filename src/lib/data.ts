import { supabase } from "@/lib/supabaseClient";
import { chunk, fetchAllRows } from "@/lib/fetchAll";
import { isCancelled, readDuration, readGuests, readPrice, type Game, type Player } from "./types";
import { oldGameBand, oldSkillToLevel, readLevel } from "./level";

/* ── Games data for the redesigned UI ───────────────────────────
   Reuses the existing Supabase client (src/lib/supabaseClient.ts), so the
   same env vars and auth setup apply — nothing here changes them.
   `rowToGame` maps OUR real `games` columns to the UI `Game` type. Real data
   only: a failed or empty query returns nothing, never example games.                                                              */

// A game's 0–7 range. Games store level_min/level_max once the levels change
// is applied; before that (or on a row an older app wrote), the old word
// converts with the same mapping the migration uses.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function levelRange(row: any): [number, number] {
  const min = readLevel(row.level_min);
  const max = readLevel(row.level_max);
  if (min != null && max != null && min <= max) return [min, max];
  return oldGameBand(row.skill_level);
}

// A player's 0–7 level. Before the levels change is applied the column is
// missing, so the old word converts the way the migration will convert it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function profileLevel(p: any): number | null {
  if (!p) return null;
  if ("level" in p) return readLevel(p.level);
  return oldSkillToLevel(p.skill_level);
}

// First letters of a name → up to two initials (e.g. "Jonny K." → "JK").
export function initialsFrom(name?: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  const letters = (parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : parts[0][1] ?? "");
  return letters.toUpperCase() || "P";
}

// Build the real player list for a game: who is in game_players, paired with
// their profile name + skill. Falls back gracefully if names can't be read.
async function getPlayersForGame(
  gameId: string,
  createdBy?: string | null,
): Promise<Player[]> {
  const { data: rows, error } = await supabase
    .from("game_players")
    .select("user_id")
    .eq("game_id", gameId);
  if (error || !rows || rows.length === 0) return [];

  const ids = rows.map((r) => r.user_id as string);
  const { data: profiles } = await supabase
    .from("profiles")
    .select("*") // every column, so the 0–7 level is read once it exists
    .in("id", ids);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const byId = new Map<string, any>();
  for (const p of profiles ?? []) byId.set(p.id as string, p);

  return ids.map((id) => {
    const p = byId.get(id);
    return {
      id,
      name: p?.name ?? "Player",
      initials: initialsFrom(p?.name),
      level: profileLevel(p),
      skill: p?.skill_level ?? null,
      isOrganiser: createdBy != null && id === createdBy,
      avatarUrl: p?.avatar_url ?? null,
    } satisfies Player;
  });
}

// Fills in names, photos and levels for players and the waiting list, read with
// the signed-in player's own sign-in. Profiles are only readable by signed-in
// players, and the game page is first built on the server without one, so it
// arrives showing "Player"; this puts the real names back once the phone knows
// who is looking. A failed read leaves things as they were.
export async function withNames<P extends { id: string }, Q extends { userId: string }>(
  players: P[],
  queue: Q[],
  createdBy?: string | null,
): Promise<{ players: (P & Partial<Player>)[]; queue: Q[] } | null> {
  const ids = [...new Set([...players.map((p) => p.id), ...queue.map((q) => q.userId)])];
  if (ids.length === 0) return null;
  const { data, error } = await supabase.from("profiles").select("*").in("id", ids);
  if (error || !data) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const byId = new Map<string, any>(data.map((p) => [p.id as string, p]));
  return {
    players: players.map((p) => {
      const prof = byId.get(p.id);
      if (!prof) return p;
      return {
        ...p,
        name: prof.name ?? "Player",
        initials: initialsFrom(prof.name),
        level: profileLevel(prof),
        skill: prof.skill_level ?? null,
        avatarUrl: prof.avatar_url ?? null,
        isOrganiser: createdBy != null && p.id === createdBy,
      };
    }),
    queue: queue.map((q) => {
      const prof = byId.get(q.userId);
      return prof ? { ...q, name: prof.name ?? "Player", avatarUrl: prof.avatar_url ?? null } : q;
    }),
  };
}

// Like getPlayersForGame, but for MANY games at once — used by the list screens
// (home and /games). It reads every game_players row for the given games in ONE
// query, looks up all those players' names/skills in ONE more, then groups them
// by game. Returns a map of game id → its players.
//
// This is the fix for "always 4 slots left": the list now knows each game's
// real joined players, so slotsLeft (maxPlayers − players.length) reflects the
// live game_players count — the exact same source the detail page uses.
async function getPlayersForGames(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  gameRows: any[],
): Promise<Map<string, Player[]>> {
  const byGame = new Map<string, Player[]>();
  if (gameRows.length === 0) return byGame;

  const gameIds = gameRows.map((g) => String(g.id));

  // 1. Every "who is in which game" link, for all these games. In groups of
  // 100 games: that keeps the web address short, and 100 games' players stay
  // well under Supabase's 1,000-rows-per-request cap.
  const linkPages = await Promise.all(
    chunk(gameIds, 100).map((ids) =>
      supabase.from("game_players").select("game_id, user_id").in("game_id", ids),
    ),
  );
  if (linkPages.some((p) => p.error)) return byGame;
  const links = linkPages.flatMap((p) => p.data ?? []);
  if (links.length === 0) return byGame;

  // 2. One profile lookup for every player that appears (name + skill).
  // In batches, because every id goes into the request's web address and a
  // long list of players would make it too long.
  const userIds = Array.from(new Set(links.map((l) => l.user_id as string)));
  const batches: string[][] = [];
  for (let i = 0; i < userIds.length; i += 100) batches.push(userIds.slice(i, i + 100));
  const profiles = (
    await Promise.all(
      batches.map((ids) => supabase.from("profiles").select("*").in("id", ids)),
    )
  ).flatMap((r) => r.data ?? []);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const profileById = new Map<string, any>();
  for (const p of profiles ?? []) profileById.set(p.id as string, p);

  // Who created each game, so we can flag the organiser (same as single-game).
  const createdByGame = new Map<string, string | null>();
  for (const g of gameRows) createdByGame.set(String(g.id), g.created_by ?? null);

  // 3. Group the player links under their game.
  for (const link of links) {
    const gameId = String(link.game_id);
    const userId = link.user_id as string;
    const profile = profileById.get(userId);
    const createdBy = createdByGame.get(gameId);
    const player: Player = {
      id: userId,
      name: profile?.name ?? "Player",
      initials: initialsFrom(profile?.name),
      level: profileLevel(profile),
      skill: profile?.skill_level ?? null,
      isOrganiser: createdBy != null && userId === createdBy,
      avatarUrl: profile?.avatar_url ?? null,
    };
    const list = byGame.get(gameId) ?? [];
    list.push(player);
    byGame.set(gameId, list);
  }
  return byGame;
}

// Maps one row of OUR `games` table (id, venue, location, game_time,
// skill_level, max_players, created_by, created_at) to the UI `Game` type.
// Fields the design shows but our schema doesn't store yet (duration, format,
// court fee, joined players) use sensible defaults — noted inline.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToGame(row: any, players: Player[] = []): Game {
  const [levelMin, levelMax] = levelRange(row);
  return {
    id: String(row.id),
    venue: row.venue ?? "Unknown venue",
    courtLabel: row.location ?? undefined, // our "location" → the court label line
    area: row.location ?? undefined, // same location, kept separate for the Area filter
    distanceKm: undefined, // worked out on the phone, once the player shares their location
    venueId: row.venue_id != null ? String(row.venue_id) : undefined, // missing column (before the venues migration) = none
    startsAt: row.game_time, // our timestamp column
    durationMins: readDuration(row.duration_mins), // null = not set (older games)
    courtNumber: row.court_number ?? null, // null = not set (older games)
    levelMin,
    levelMax,
    isCompetitive: row.is_competitive !== false, // missing column (older database) = competitive, as before
    format: "doubles", // not stored yet — default
    maxPlayers: row.max_players ?? 4,
    players, // real joined players (from game_players); empty list = open slots
    guestCount: readGuests(row.guest_count), // friends not on the app; each holds a spot
    createdBy: row.created_by ?? undefined, // who created the game (for owner-only actions)
    status: row.status ?? undefined, // "active" / "cancelled" (drives browse filtering + label)
    createdAt: row.created_at ?? undefined, // when the row was made (group-thread ordering)
    // readPrice turns a missing column (undefined, which is what comes
    // back before the price migration is run) into null, so this is safe
    // either side of the migration.
    pricePerPlayer: readPrice(row.price_per_player), // null = no price set
    // Strict === true so a missing column (undefined, before the migration
    // is run) reads as "not closed" rather than anything surprising. This
    // deliberately does NOT touch players/maxPlayers: closing a game by
    // hand never changes its count.
    isManuallyClosed: row.is_manually_closed === true,
    recursWeekly: row.recurs_weekly ?? false, // repeats weekly (rolls forward after it's played)
    seriesId: row.series_id != null ? String(row.series_id) : undefined, // weekly-chain root id
  };
}

// ── Showing only upcoming games ────────────────────────────────────────────
// This is a "find and join a game" app, so we only ever show games that
// haven't happened yet — ones starting now or later. Anything whose start time
// has already passed is hidden everywhere it's listed.

// True if this game starts now or in the future (i.e. hasn't already happened).
// `startsAt` is an ISO timestamp; comparing the two as moments in time means
// timezones don't matter here.
export function isUpcoming(game: Game): boolean {
  const start = new Date(game.startsAt).getTime();
  if (isNaN(start)) return true; // unreadable time → keep it rather than lose it
  return start >= Date.now();
}

// For screens that can tell "no games" apart from "couldn't load": a failed
// read throws, so it never claims there are no games when it doesn't know.
export async function loadGames(): Promise<Game[]> {
  // Discover lists EVERY upcoming game, and its filters work on the whole list,
  // so this reads page by page until none are left. It used to stop at 200
  // (and before that 20), which hid any game further out than that.
  const now = new Date().toISOString();
  const data = await fetchAllRows((from, to) =>
    supabase
      .from("games")
      .select("*")
      .gte("game_time", now) // skip games that already happened
      .is("group_id", null) // group games are proposed inside a group's own thread
      // only — never on the public Discover list.
      .order("game_time", { ascending: true }) // soonest first
      .order("id", { ascending: true }) // tie-break, so pages never overlap or skip
      .range(from, to),
  );
  if (data.length === 0) return [];

  // Load the real joined players for ALL these games in one batch, then build
  // each game WITH its players so "slots left" on every card is accurate.
  const playersByGame = await getPlayersForGames(data);
  const games = data.map((row) =>
    rowToGame(row, playersByGame.get(String(row.id)) ?? []),
  );

  // Final safety net: hide any past games AND any cancelled games (this is a
  // browse list — only live, joinable games belong here), soonest first.
  return games
    .filter((g) => isUpcoming(g) && !isCancelled(g))
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
}

// A venue's upcoming open games (not group games, not cancelled), soonest
// first, with their players. A failed read throws.
export async function getUpcomingGamesAtVenue(venueId: string, limit = 20): Promise<Game[]> {
  const { data, error } = await supabase
    .from("games")
    .select("*")
    .eq("venue_id", venueId)
    .gte("game_time", new Date().toISOString())
    .is("group_id", null)
    .order("game_time", { ascending: true })
    .limit(limit);
  if (error) throw error;
  const games = await withPlayers(data ?? []);
  return games.filter((g) => isUpcoming(g) && !isCancelled(g));
}

// Particular games with their players, in one batch. Unlike the browse lists this
// keeps past and cancelled games. A failed read throws.
export async function getGamesByIds(ids: string[]): Promise<Game[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("games").select("*").in("id", ids);
  if (error) throw error;
  const playersByGame = await getPlayersForGames(data ?? []);
  return (data ?? []).map((row) => rowToGame(row, playersByGame.get(String(row.id)) ?? []));
}

// Games already read from the table, with their players added: saves reading
// the same rows again just to get the players.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function withPlayers(rows: any[]): Promise<Game[]> {
  const playersByGame = await getPlayersForGames(rows);
  return rows.map((row) => rowToGame(row, playersByGame.get(String(row.id)) ?? []));
}

export async function getGame(id: string): Promise<Game | null> {
  const { data, error } = await supabase
    .from("games")
    .select("*")
    .eq("id", id)
    .single();
  if (!error && data) {
    const players = await getPlayersForGame(String(data.id), data.created_by);
    return rowToGame(data, players);
  }
  return null;
}

// getGame for the pages that open a game. A failed read throws, so it reaches the
// error page and its Try Again, rather than telling someone the game doesn't exist.
// Null means it really isn't there: no such row, or an id that can't be one.
export async function getGameOrThrow(id: string): Promise<Game | null> {
  const { data, error } = await supabase.from("games").select("*").eq("id", id).single();
  if (error) {
    if (error.code === "PGRST116" || error.code === "22P02") return null;
    throw new Error(error.message);
  }
  const players = await getPlayersForGame(String(data.id), data.created_by);
  return rowToGame(data, players);
}

// Every game proposed inside ONE group — same UI Game shape as getGames(),
// same batched player-loading, just filtered by group_id instead of
// "upcoming and off Discover". Ordered oldest-proposed first so the group
// thread page can interleave them into the message stream by createdAt.
// An empty group simply has no proposals yet, which is a normal, real state.
export async function getGamesForGroup(groupId: string): Promise<Game[]> {
  const { data, error } = await supabase
    .from("games")
    .select("*")
    .eq("group_id", groupId)
    .order("created_at", { ascending: true });

  if (error || !data || data.length === 0) return [];

  const playersByGame = await getPlayersForGames(data);
  return data.map((row) =>
    rowToGame(row, playersByGame.get(String(row.id)) ?? []),
  );
}
