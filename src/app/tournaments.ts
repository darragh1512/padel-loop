// Tournaments for pairs (tables added by 20261206160000_tournaments.sql).
// Until that's applied, reads answer NotSwitchedOn and the screens say so.
// The draw is made here (seeded by level) and checked by the database.

import { supabase } from "@/lib/supabaseClient";
import { seedOrder, knockoutDraw, groupDraw, groupStandings, knockoutFromGroups, type GroupRow } from "@/lib/formats/tournament";
import { confirmationState, type LevelState, type ScoreEntry } from "@/lib/formats/competitive";
import { NotSwitchedOn, getScoreEntries, type PlayType } from "./events";

export { NotSwitchedOn };
const missing = (code?: string) => code === "42P01" || code === "PGRST205" || code === "PGRST202";
type Result<T = true> = { ok: T } | { error: string };

export type TFormat = "knockout" | "groups";
export type TStatus = "entry" | "groups" | "knockout" | "finished" | "cancelled";
export type Tournament = {
  id: string;
  name: string;
  organiserId: string;
  venueName: string;
  startsAt: string;
  format: TFormat;
  maxPairs: number;
  groupCount: number | null;
  status: TStatus;
  playType: PlayType;
};
export type TEntry = { id: string; userId: string; partnerId: string | null; partnerName: string | null; name: string; level: number | null; status: "in" | "waiting" | "withdrawn" };
export type TMatch = {
  id: string;
  stage: "group" | "knockout";
  groupNo: number;
  round: number;
  slot: number;
  entry1: string | null;
  entry2: string | null;
  score1: number | null;
  score2: number | null;
  winner: string | null;
  /** Competitive tournaments only (null when friendly, or before 20261207100000). */
  levelState: LevelState | null;
  entries: (ScoreEntry & { levelChange: number | null })[];
  /** When the match was drawn (for the 48-hour confirm window). */
  createdAt: string | null;
};
export type TournamentDetail = { tournament: Tournament; entries: TEntry[]; matches: TMatch[] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const rowToTournament = (r: any): Tournament => ({
  id: String(r.id),
  name: r.name,
  organiserId: r.organiser_id,
  venueName: r.venue_name,
  startsAt: r.starts_at,
  format: r.format,
  maxPairs: Number(r.max_pairs),
  groupCount: r.group_count == null ? null : Number(r.group_count),
  status: r.status,
  playType: r.play_type === "competitive" ? "competitive" : "friendly",
});
const sid = (v: unknown) => (v == null ? null : String(v));

export async function getTournament(id: string): Promise<TournamentDetail | null> {
  if (!/^\d+$/.test(id)) return null;
  const { data: t, error } = await supabase.from("tournaments").select("*").eq("id", id).maybeSingle();
  if (error) {
    if (missing(error.code)) throw new NotSwitchedOn();
    throw new Error(error.message);
  }
  if (!t) return null;
  const [en, ms] = await Promise.all([
    supabase.from("tournament_entries").select("*").eq("tournament_id", id).order("created_at").order("id"),
    supabase.from("tournament_matches").select("*").eq("tournament_id", id).order("stage").order("group_no").order("round").order("slot"),
  ]);
  const err = en.error ?? ms.error;
  if (err) throw new Error(err.message);
  const scoreEntries = await getScoreEntries("tournament_score_entries", (ms.data ?? []).map((r) => Number(r.id)));
  return {
    tournament: rowToTournament(t),
    entries: (en.data ?? []).map((r) => ({
      id: String(r.id),
      userId: r.user_id,
      partnerId: r.partner_id ?? null,
      partnerName: r.partner_name ?? null,
      name: r.name,
      level: r.level == null ? null : Number(r.level),
      status: r.status,
    })),
    matches: (ms.data ?? []).map((r) => ({
      id: String(r.id),
      stage: r.stage,
      groupNo: Number(r.group_no ?? 0),
      round: Number(r.round),
      slot: Number(r.slot),
      entry1: sid(r.entry1),
      entry2: sid(r.entry2),
      score1: r.score1 ?? null,
      score2: r.score2 ?? null,
      winner: sid(r.winner),
      levelState: r.level_state ?? null,
      entries: scoreEntries.get(String(r.id)) ?? [],
      createdAt: r.created_at ?? null,
    })),
  };
}

export type NewTournament = { name: string; venueName: string; startsAt: string; format: TFormat; maxPairs: number; groupCount: number | null; playType: PlayType };

export async function createTournament(organiserId: string, t: NewTournament): Promise<Result<string>> {
  const { data, error } = await supabase
    .from("tournaments")
    .insert({
      name: t.name.trim(),
      organiser_id: organiserId,
      venue_name: t.venueName.trim(),
      starts_at: t.startsAt,
      format: t.format,
      max_pairs: t.maxPairs,
      group_count: t.format === "groups" ? t.groupCount : null,
      // Sent only when competitive, so a friendly one still saves before
      // 20261207100000 adds the column.
      ...(t.playType === "competitive" ? { play_type: "competitive" } : {}),
    })
    .select("id")
    .single();
  if (error || !data) {
    if (missing(error?.code)) return { error: "Tournaments aren't switched on yet." };
    if (t.playType === "competitive" && /play_type/.test(error?.message ?? "")) {
      return { error: "Competitive tournaments aren't switched on yet. Choose Friendly for now." };
    }
    return { error: error?.message ?? "Couldn't create the tournament." };
  }
  return { ok: String(data.id) };
}

export async function enterTournament(
  tournamentId: string,
  me: { userId: string; name: string; level: number | null },
  partner: { userId: string | null; name: string; level: number | null },
): Promise<Result<"in" | "waiting">> {
  const levels = [me.level, partner.level].filter((l): l is number => l != null);
  const { data, error } = await supabase
    .from("tournament_entries")
    .insert({
      tournament_id: Number(tournamentId),
      user_id: me.userId,
      partner_id: partner.userId,
      partner_name: partner.userId ? null : partner.name.trim().slice(0, 40),
      name: `${me.name} & ${partner.name}`.slice(0, 90),
      level: levels.length ? Math.round((10 * levels.reduce((a, b) => a + b, 0)) / levels.length) / 10 : null,
    })
    .select("status")
    .single();
  if (error || !data) return { error: error?.code === "23505" ? "One of you is already entered." : error?.message ?? "Couldn't enter." };
  return { ok: data.status };
}

export async function withdraw(entryId: string): Promise<Result> {
  const { error } = await supabase.rpc("tournament_withdraw", { p_entry_id: Number(entryId) });
  return error ? { error: error.message } : { ok: true };
}

export async function cancelTournament(id: string): Promise<Result> {
  const { error } = await supabase.from("tournaments").update({ status: "cancelled" }).eq("id", id);
  return error ? { error: error.message } : { ok: true };
}

const seeds = (entries: TEntry[]) => seedOrder(entries.filter((e) => e.status === "in").map((e) => ({ id: e.id, level: e.level })));

/** Group tables, worked out from the group matches. */
export function groupTables(detail: TournamentDetail): { groupNo: number; rows: GroupRow[] }[] {
  const nos = [...new Set(detail.matches.filter((m) => m.stage === "group").map((m) => m.groupNo))].sort((a, b) => a - b);
  return nos.map((g) => {
    const ms = detail.matches.filter((m) => m.stage === "group" && m.groupNo === g);
    const entries = [...new Set(ms.flatMap((m) => [m.entry1, m.entry2]).filter((x): x is string => !!x))];
    return { groupNo: g, rows: groupStandings(entries, ms.map((m) => ({ a: m.entry1!, b: m.entry2!, scoreA: m.score1, scoreB: m.score2 }))) };
  });
}

/** Makes and saves the next draw: the groups, or the knockout bracket. */
export async function makeDraw(detail: TournamentDetail): Promise<Result> {
  const t = detail.tournament;
  let stage: "group" | "knockout";
  let list: { group?: number; slot: number; a: number; b: number | null }[];
  if (t.format === "groups" && t.status === "entry") {
    stage = "group";
    const s = seeds(detail.entries);
    const count = Math.min(t.groupCount ?? 2, Math.floor(s.length / 2));
    if (count < 1) return { error: "At least 2 pairs are needed." };
    list = groupDraw(s, count).flatMap((g, gi) => g.matches.map((m, i) => ({ group: gi + 1, slot: i, a: Number(m.a), b: Number(m.b) })));
  } else {
    stage = "knockout";
    const r1 =
      t.format === "groups"
        ? (() => {
            const tables = groupTables(detail);
            return knockoutFromGroups(tables.map((g) => g.rows[0]?.id).filter(Boolean), tables.map((g) => g.rows[1]?.id).filter(Boolean));
          })()
        : knockoutDraw(seeds(detail.entries));
    if (r1.length === 0) return { error: "At least 2 pairs are needed." };
    list = r1.map((m, i) => ({ slot: i, a: Number(m.a), b: m.b == null ? null : Number(m.b) }));
  }
  const { error } = await supabase.rpc("tournament_save_draw", { p_tournament_id: Number(t.id), p_stage: stage, p_matches: list });
  return error ? { error: error.message } : { ok: true };
}

export async function scoreMatch(matchId: string, s1: number, s2: number): Promise<Result> {
  const { error } = await supabase.rpc("tournament_score", { p_match_id: Number(matchId), p_score1: s1, p_score2: s2 });
  return error ? { error: error.message } : { ok: true };
}

/** One of the four players confirms a match's score (or gives the score they
 *  saw, which disputes it unless the other three agree). */
export async function confirmMatch(matchId: string, s1: number, s2: number): Promise<Result> {
  const { error } = await supabase.rpc("tournament_confirm_score", { p_match_id: Number(matchId), p_score1: s1, p_score2: s2 });
  return error ? { error: error.message } : { ok: true };
}

/** The four places in a match, pair 1 first: app user (null if typed by name) and name. */
export function matchPlayers(detail: TournamentDetail, m: TMatch): { userId: string | null; name: string }[] {
  const pair = (eid: string | null) => {
    const e = detail.entries.find((x) => x.id === eid);
    if (!e) return [];
    const [first, second] = e.name.split(" & ");
    return [
      { userId: e.userId, name: first ?? "Player" },
      { userId: e.partnerId, name: second ?? e.partnerName ?? "Partner" },
    ];
  };
  return [...pair(m.entry1), ...pair(m.entry2)];
}

/** Where a match stands for levels. Null for a friendly tournament, or until both pairs are known. */
export function matchLevelState(detail: TournamentDetail, m: TMatch): LevelState | null {
  if (detail.tournament.playType !== "competitive" || !m.entry1 || !m.entry2) return null;
  return m.levelState ?? confirmationState(matchPlayers(detail, m).map((p) => p.userId), m.entries);
}

export async function getMyTournaments(userId: string): Promise<Tournament[]> {
  const [own, ent] = await Promise.all([
    supabase.from("tournaments").select("*").eq("organiser_id", userId),
    supabase.from("tournament_entries").select("tournament_id").or(`user_id.eq.${userId},partner_id.eq.${userId}`),
  ]);
  const err = own.error ?? ent.error;
  if (err) {
    if (missing(err.code)) throw new NotSwitchedOn();
    throw new Error(err.message);
  }
  const ids = [...new Set([...(own.data ?? []).map((r) => Number(r.id)), ...(ent.data ?? []).map((r) => Number(r.tournament_id))])];
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("tournaments").select("*").in("id", ids).order("starts_at");
  if (error) throw new Error(error.message);
  return (data ?? []).map(rowToTournament);
}

export const ROUND_NAME = (round: number, rounds: number) =>
  round === rounds ? "Final" : round === rounds - 1 ? "Semi-finals" : round === rounds - 2 ? "Quarter-finals" : `Round ${round}`;
