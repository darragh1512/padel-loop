// Friend leagues and ladders (tables added by
// 20261206130000_leagues_ladders.sql). Until that's applied, reads answer
// NotSwitchedOn and the screens say so.
//
// League results are never typed in here: a fixture is played when a normal
// game with exactly those two teams has its result confirmed (league_results).

import { supabase } from "@/lib/supabaseClient";
import { leagueTable, pairsFixtures, individualFixtures, type LeagueRow } from "@/lib/formats/league";
import { NotSwitchedOn, type PlayType } from "./events";
import { readPlayType } from "@/lib/play-type";

export { NotSwitchedOn };
const missing = (code?: string) => code === "42P01" || code === "PGRST205" || code === "PGRST202";
type Result<T = true> = { ok: T } | { error: string };

export type Mode = "pairs" | "individual";

export type League = {
  id: string;
  name: string;
  organiserId: string;
  groupId: string | null;
  mode: Mode;
  startsOn: string; // YYYY-MM-DD
  weeks: number;
  status: "active" | "finished";
  /** Friendly or Competitive (20261207130000). Competitive until that runs. */
  playType: PlayType;
};
export type Entrant = { id: string; userId: string; partnerId: string | null; name: string; removedAt: string | null; removedReason: string | null };
export type FixtureStatus = "scheduled" | "cancelled" | "walkover";
export type Fixture = {
  id: string;
  week: number;
  team1: string[];
  team2: string[];
  team1Games: number | null;
  team2Games: number | null;
  /** "scheduled" until someone in it is removed (20261207110000). */
  status: FixtureStatus;
  /** For a walkover: the side that gets the win (1 or 2). */
  walkoverWinner: 1 | 2 | null;
};
export type LeagueDetail = { league: League; entrants: Entrant[]; fixtures: Fixture[]; table: (LeagueRow & { name: string })[] };

export type Ladder = {
  id: string;
  name: string;
  organiserId: string;
  mode: Mode;
  acceptHours: number;
  inactiveDays: number;
  /** Friendly or Competitive (20261207130000). Competitive until that runs. */
  playType: PlayType;
};
export type Rung = { id: string; userId: string; partnerId: string | null; name: string; position: number; lastActiveAt: string };
export type RemovedRung = { id: string; userId: string; partnerId: string | null; name: string; removedAt: string; removedReason: string | null };
export type Challenge = {
  id: string;
  challengerId: string;
  defenderId: string;
  status: "pending" | "accepted" | "declined" | "expired" | "played" | "cancelled";
  respondBy: string;
  challengerWon: boolean | null;
  score: string | null;
  createdAt: string;
};
export type LadderDetail = { ladder: Ladder; rungs: Rung[]; removed: RemovedRung[]; challenges: Challenge[] };

// ── Leagues ──────────────────────────────────────────────────────────────────

/** Saves a new league or ladder with its Friendly/Competitive setting. If the
 *  database change that adds play_type (20261207130000) hasn't run, it saves
 *  again without it, so creating never breaks; it then reads as Competitive,
 *  as every league and ladder did before. */
async function insertWithPlayType(table: "leagues" | "ladders", row: Record<string, unknown>, playType: PlayType) {
  const first = await supabase.from(table).insert({ ...row, play_type: playType }).select("id").single();
  if (first.error && /play_type/.test(first.error.message ?? "")) {
    return await supabase.from(table).insert(row).select("id").single();
  }
  return first;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rowToLeague = (r: any): League => ({
  id: String(r.id),
  name: r.name,
  organiserId: r.organiser_id,
  groupId: r.group_id == null ? null : String(r.group_id),
  mode: r.mode,
  startsOn: r.starts_on,
  weeks: Number(r.weeks),
  status: r.status,
  playType: readPlayType(r.play_type),
});

/** The entrant a player belongs to (themselves, or their pair). */
function entrantOf(entrants: Entrant[], userId: string) {
  return entrants.find((e) => e.userId === userId || e.partnerId === userId) ?? null;
}

/** Entrants still in the league (not removed). */
export const activeEntrants = (entrants: Entrant[]) => entrants.filter((e) => !e.removedAt);

export async function getLeague(id: string): Promise<LeagueDetail | null> {
  if (!/^\d+$/.test(id)) return null;
  const { data: l, error } = await supabase.from("leagues").select("*").eq("id", id).maybeSingle();
  if (error) {
    if (missing(error.code)) throw new NotSwitchedOn();
    throw new Error(error.message);
  }
  if (!l) return null;
  const [en, fx, rs] = await Promise.all([
    supabase.from("league_entrants").select("*").eq("league_id", id).order("id"),
    supabase.from("league_fixtures").select("*").eq("league_id", id).order("week").order("id"),
    supabase.rpc("league_results", { p_league_id: Number(id) }),
  ]);
  const err = en.error ?? fx.error ?? rs.error;
  if (err) throw new Error(err.message);
  const entrants: Entrant[] = (en.data ?? []).map((r) => ({
    id: String(r.id),
    userId: r.user_id,
    partnerId: r.partner_id ?? null,
    name: r.name,
    removedAt: r.removed_at ?? null,
    removedReason: r.removed_reason ?? null,
  }));
  const results = new Map(((rs.data ?? []) as { fixture_id: number; team1_games: number; team2_games: number }[]).map((r) => [String(r.fixture_id), r]));
  const fixtures: Fixture[] = (fx.data ?? []).map((r) => {
    const res = results.get(String(r.id));
    const status: FixtureStatus = r.status === "cancelled" || r.status === "walkover" ? r.status : "scheduled";
    return {
      id: String(r.id),
      week: Number(r.week),
      team1: r.team1,
      team2: r.team2,
      team1Games: status === "scheduled" ? res?.team1_games ?? null : null,
      team2Games: status === "scheduled" ? res?.team2_games ?? null : null,
      status,
      walkoverWinner: r.walkover_winner === 1 || r.walkover_winner === 2 ? r.walkover_winner : null,
    };
  });
  const league = rowToLeague(l);
  // In a pairs league the table is by pair; individually, by player.
  const sideOf = (team: string[]) =>
    league.mode === "pairs" ? [entrantOf(entrants, team[0])?.id].filter((x): x is string => !!x) : team.map((u) => entrantOf(entrants, u)?.id).filter((x): x is string => !!x);
  // A walkover's loss goes only to whoever was removed (in an individual
  // league their partner that week isn't blamed).
  const removedIds = new Set(entrants.filter((e) => e.removedAt).map((e) => e.id));
  const table = leagueTable(
    entrants.map((e) => e.id),
    fixtures
      .filter((f) => f.status !== "cancelled")
      .map((f) => {
        const home = sideOf(f.team1);
        const away = sideOf(f.team2);
        if (f.status === "walkover" && f.walkoverWinner) {
          const losers = f.walkoverWinner === 1 ? away : home;
          return { home, away, homeGames: null, awayGames: null, walkover: f.walkoverWinner === 1 ? ("home" as const) : ("away" as const), forfeit: losers.filter((id) => removedIds.has(id)) };
        }
        return { home, away, homeGames: f.team1Games, awayGames: f.team2Games };
      }),
    removedIds,
  ).map((r) => ({ ...r, name: entrants.find((e) => e.id === r.id)?.name ?? "Player" }));
  return { league, entrants, fixtures, table };
}

/** A name for a side of a fixture: the pair's name, or the two players'. */
export function sideName(detail: LeagueDetail, team: string[]): string {
  if (detail.league.mode === "pairs") return entrantOf(detail.entrants, team[0])?.name ?? "Pair";
  return team.map((u) => entrantOf(detail.entrants, u)?.name ?? "Player").join(" & ");
}

export type NewEntrant = { userId: string; partnerId: string | null; name: string };

export async function createLeague(
  organiserId: string,
  input: { name: string; mode: Mode; startsOn: string; weeks: number; groupId: string | null; playType: PlayType },
  entrants: NewEntrant[],
): Promise<Result<string>> {
  const { data, error } = await insertWithPlayType("leagues", { name: input.name.trim(), organiser_id: organiserId, mode: input.mode, starts_on: input.startsOn, weeks: input.weeks, group_id: input.groupId ? Number(input.groupId) : null }, input.playType);
  if (error || !data) return { error: missing(error?.code) ? "Leagues aren't switched on yet." : error?.message ?? "Couldn't create the league." };
  const id = String(data.id);
  const { error: e2 } = await supabase
    .from("league_entrants")
    .insert(entrants.map((e) => ({ league_id: Number(id), user_id: e.userId, partner_id: e.partnerId, name: e.name })));
  if (e2) return { error: `The league was created, but the players couldn't be added: ${e2.message}` };
  return { ok: id };
}

/** Draws every week's fixtures and saves them (once). */
export async function generateFixtures(detail: LeagueDetail): Promise<Result> {
  const { league } = detail;
  const entrants = activeEntrants(detail.entrants);
  let list: { week: number; team1: string[]; team2: string[] }[];
  if (league.mode === "pairs") {
    const byId = new Map(entrants.map((e) => [e.id, e]));
    const weeks = pairsFixtures(entrants.map((e) => e.id)).slice(0, league.weeks);
    list = weeks.flatMap((w, i) =>
      w.map(([a, b]) => ({
        week: i + 1,
        team1: [byId.get(a)!.userId, byId.get(a)!.partnerId!],
        team2: [byId.get(b)!.userId, byId.get(b)!.partnerId!],
      })),
    );
  } else {
    const weeks = individualFixtures(entrants.map((e) => e.userId), league.weeks, Number(league.id));
    list = weeks.flatMap((w, i) => w.map((m) => ({ week: i + 1, team1: m.team1, team2: m.team2 })));
  }
  if (list.length === 0) return { error: league.mode === "pairs" ? "A league needs at least 2 pairs." : "A league needs at least 4 players." };
  const { error } = await supabase.rpc("league_set_fixtures", { p_league_id: Number(league.id), p_fixtures: list });
  return error ? { error: error.message } : { ok: true };
}

export type RemoveOutcome = "cancel" | "walkover";

/** The organiser removes a player (in a fixed-pairs league, their pair). Their
 *  unplayed fixtures are cancelled or given as walkovers. Returns how many
 *  fixtures that closed. */
export async function removeFromLeague(leagueId: string, userId: string, reason: string, outcome: RemoveOutcome): Promise<Result<number>> {
  const { data, error } = await supabase.rpc("league_remove_player", { p_league_id: Number(leagueId), p_user_id: userId, p_reason: reason.trim(), p_outcome: outcome });
  if (error) return { error: missing(error.code) ? "Removing players isn't switched on yet." : error.message };
  return { ok: Number(data ?? 0) };
}

// ── Ladders ──────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rowToLadder = (l: any): Ladder => ({
  id: String(l.id),
  name: l.name,
  organiserId: l.organiser_id,
  mode: l.mode,
  acceptHours: Number(l.accept_hours),
  inactiveDays: Number(l.inactive_days),
  playType: readPlayType(l.play_type),
});

export async function getLadder(id: string): Promise<LadderDetail | null> {
  if (!/^\d+$/.test(id)) return null;
  // Apply the time rules first (expired challenges, inactivity), so everyone
  // sees the ladder as it stands. A failure here mustn't hide the ladder.
  await supabase.rpc("ladder_tidy", { p_ladder_id: Number(id) });
  const { data: l, error } = await supabase.from("ladders").select("*").eq("id", id).maybeSingle();
  if (error) {
    if (missing(error.code)) throw new NotSwitchedOn();
    throw new Error(error.message);
  }
  if (!l) return null;
  const [rg, ch] = await Promise.all([
    supabase.from("ladder_rungs").select("*").eq("ladder_id", id).order("position"),
    supabase.from("ladder_challenges").select("*").eq("ladder_id", id).order("created_at", { ascending: false }),
  ]);
  const err = rg.error ?? ch.error;
  if (err) throw new Error(err.message);
  return {
    ladder: rowToLadder(l),
    rungs: (rg.data ?? [])
      .filter((r) => r.position != null && !r.removed_at)
      .map((r) => ({ id: String(r.id), userId: r.user_id, partnerId: r.partner_id ?? null, name: r.name, position: Number(r.position), lastActiveAt: r.last_active_at })),
    removed: (rg.data ?? [])
      .filter((r) => r.removed_at)
      .map((r) => ({ id: String(r.id), userId: r.user_id, partnerId: r.partner_id ?? null, name: r.name, removedAt: r.removed_at, removedReason: r.removed_reason ?? null })),
    challenges: (ch.data ?? []).map((r) => ({
      id: String(r.id),
      challengerId: String(r.challenger_id),
      defenderId: String(r.defender_id),
      status: r.status,
      respondBy: r.respond_by,
      challengerWon: r.challenger_won ?? null,
      score: r.score ?? null,
      createdAt: r.created_at,
    })),
  };
}

export async function createLadder(
  organiserId: string,
  input: { name: string; mode: Mode; acceptHours: number; inactiveDays: number; groupId: string | null; playType: PlayType },
  rungs: NewEntrant[],
): Promise<Result<string>> {
  const { data, error } = await insertWithPlayType("ladders", { name: input.name.trim(), organiser_id: organiserId, mode: input.mode, accept_hours: input.acceptHours, inactive_days: input.inactiveDays, group_id: input.groupId ? Number(input.groupId) : null }, input.playType);
  if (error || !data) return { error: missing(error?.code) ? "Ladders aren't switched on yet." : error?.message ?? "Couldn't create the ladder." };
  const id = String(data.id);
  // One at a time, so the order chosen is the starting order (each goes to the bottom).
  for (const r of rungs) {
    const { error: e2 } = await supabase.from("ladder_rungs").insert({ ladder_id: Number(id), user_id: r.userId, partner_id: r.partnerId, name: r.name, position: 1 });
    if (e2) return { error: `The ladder was created, but not everyone could be added: ${e2.message}` };
  }
  return { ok: id };
}

const rpc = async (name: string, args: Record<string, unknown>): Promise<Result> => {
  const { error } = await supabase.rpc(name, args);
  return error ? { error: error.message } : { ok: true };
};
export const challenge = (defenderRung: string) => rpc("ladder_challenge", { p_defender_rung: Number(defenderRung) });
export const respond = (challengeId: string, accept: boolean) => rpc("ladder_respond", { p_challenge_id: Number(challengeId), p_accept: accept });
/** The organiser takes a player (or their pair) off the ladder; everyone below moves up. */
export async function removeFromLadder(ladderId: string, userId: string, reason: string): Promise<Result> {
  const { error } = await supabase.rpc("ladder_remove_player", { p_ladder_id: Number(ladderId), p_user_id: userId, p_reason: reason.trim() });
  if (error) return { error: missing(error.code) ? "Removing players isn't switched on yet." : error.message };
  return { ok: true };
}
export const report = (challengeId: string, challengerWon: boolean, score: string) =>
  rpc("ladder_report", { p_challenge_id: Number(challengeId), p_challenger_won: challengerWon, p_score: score });

// ── Lists ────────────────────────────────────────────────────────────────────

export type MyCompetitions = { leagues: League[]; ladders: Ladder[] };

/** Leagues and ladders someone runs or plays in. */
export async function getMyCompetitions(userId: string): Promise<MyCompetitions> {
  const [ol, el, od, rd] = await Promise.all([
    supabase.from("leagues").select("*").eq("organiser_id", userId),
    supabase.from("league_entrants").select("league_id").or(`user_id.eq.${userId},partner_id.eq.${userId}`),
    supabase.from("ladders").select("*").eq("organiser_id", userId),
    supabase.from("ladder_rungs").select("ladder_id").or(`user_id.eq.${userId},partner_id.eq.${userId}`),
  ]);
  const err = ol.error ?? el.error ?? od.error ?? rd.error;
  if (err) {
    if (missing(err.code)) throw new NotSwitchedOn();
    throw new Error(err.message);
  }
  const leagueIds = [...new Set([...(ol.data ?? []).map((r) => String(r.id)), ...(el.data ?? []).map((r) => String(r.league_id))])];
  const ladderIds = [...new Set([...(od.data ?? []).map((r) => String(r.id)), ...(rd.data ?? []).map((r) => String(r.ladder_id))])];
  const [ls, ds] = await Promise.all([
    leagueIds.length ? supabase.from("leagues").select("*").in("id", leagueIds.map(Number)) : Promise.resolve({ data: [], error: null }),
    ladderIds.length ? supabase.from("ladders").select("*").in("id", ladderIds.map(Number)) : Promise.resolve({ data: [], error: null }),
  ]);
  if (ls.error || ds.error) throw new Error((ls.error ?? ds.error)!.message);
  return {
    leagues: (ls.data ?? []).map(rowToLeague),
    ladders: (ds.data ?? []).map(rowToLadder),
  };
}
