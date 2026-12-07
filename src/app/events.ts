// Social nights: Americano and Mexicano events (tables added by
// 20261206120000_social_events.sql).
//
// Until that migration is applied the tables don't exist: reads then answer
// NotSwitchedOn and the screens say so, rather than crashing.
//
// Players in an event are "event players": a Padel Loop player or a guest typed
// in by name. The rotation maths (src/lib/formats) works on their ids as
// strings; the database checks every round and score again.

import { supabase } from "@/lib/supabaseClient";
import { checkLogoFile, logoPath } from "@/lib/formats/corporate";
import { nextAmericanoRound } from "@/lib/formats/americano";
import { nextMexicanoRound } from "@/lib/formats/mexicano";
import { standings, type Standing } from "@/lib/formats/standings";
import type { Round } from "@/lib/formats/types";
import type { LevelState, ScoreEntry } from "@/lib/formats/competitive";

export type EventFormat = "americano" | "mexicano";
export type EventStatus = "open" | "live" | "finished" | "cancelled";
export type PlayType = "friendly" | "competitive";

export type SocialEvent = {
  id: string;
  format: EventFormat;
  title: string;
  organiserId: string;
  venueId: string | null;
  venueName: string;
  startsAt: string;
  courts: number;
  maxPlayers: number;
  scoring: "points" | "time";
  pointsPerMatch: number | null;
  minutesPerMatch: number | null;
  mexicanoStart: "random" | "level" | null;
  status: EventStatus;
  currentRound: number;
  finishedAt: string | null;
  playType: PlayType;
  /** A company's team night (20261207120000). Null for a normal night. */
  company: { name: string; logoUrl: string | null } | null;
};

export type EventPlayer = {
  id: string;
  userId: string | null; // null for a guest
  name: string;
  level: number | null;
  status: "in" | "out";
  joinedRound: number;
};

export type EventMatch = {
  id: string;
  round: number;
  court: number;
  team1: [string, string];
  team2: [string, string];
  score1: number | null;
  score2: number | null;
  /** Competitive nights only (null when friendly, or before 20261207100000). */
  levelState: LevelState | null;
  /** Each player's own entry of the score, and what it did to their level. */
  entries: (ScoreEntry & { levelChange: number | null })[];
  /** When this match's round started: the 48-hour confirm window runs from here. */
  startedAt: string | null;
};

export type EventDetail = {
  event: SocialEvent;
  players: EventPlayer[];
  rounds: { round: number; sittingOut: string[]; matches: EventMatch[] }[];
};

/** The tables aren't there yet: the database change hasn't been applied. */
export class NotSwitchedOn extends Error {
  constructor() {
    super("Social nights aren't switched on yet.");
  }
}
const missing = (code?: string) => code === "42P01" || code === "PGRST205" || code === "PGRST202";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function rowToEvent(r: any): SocialEvent {
  return {
    id: String(r.id),
    format: r.format,
    title: r.title,
    organiserId: r.organiser_id,
    venueId: r.venue_id == null ? null : String(r.venue_id),
    venueName: r.venue_name,
    startsAt: r.starts_at,
    courts: Number(r.courts),
    maxPlayers: Number(r.max_players),
    scoring: r.scoring,
    pointsPerMatch: r.points_per_match == null ? null : Number(r.points_per_match),
    minutesPerMatch: r.minutes_per_match == null ? null : Number(r.minutes_per_match),
    mexicanoStart: r.mexicano_start ?? null,
    status: r.status,
    currentRound: Number(r.current_round ?? 0),
    finishedAt: r.finished_at ?? null,
    playType: r.play_type === "competitive" ? "competitive" : "friendly",
    company:
      r.is_corporate && typeof r.company_name === "string" && r.company_name.trim()
        ? { name: r.company_name.trim(), logoUrl: r.company_logo_path ? logoUrl(r.company_logo_path) : null }
        : null,
  };
}

const LOGO_BUCKET = "event-logos";

/** The public address of a company logo in storage. */
export function logoUrl(path: string): string {
  return supabase.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Uploads a company logo into the organiser's own folder; returns where it's kept. */
export async function uploadEventLogo(userId: string, file: File): Promise<{ path: string } | { error: string }> {
  const problem = checkLogoFile(file);
  if (problem) return { error: problem };
  const path = logoPath(userId, file.type, Date.now(), Math.random().toString(36).slice(2, 10));
  const { error } = await supabase.storage.from(LOGO_BUCKET).upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (error) {
    if (/bucket not found|not found/i.test(error.message)) return { error: "Company logos aren't switched on yet. Leave the logo out for now." };
    if (/size|too large|exceed/i.test(error.message)) return { error: "That logo is too big. Choose one under 5 MB." };
    if (/mime|type/i.test(error.message)) return { error: "Choose the logo as a PNG, JPEG or WebP picture." };
    return { error: error.message };
  }
  return { path };
}

/** "Aoife Murphy" → "Aoife M": enough to tell people apart on a shared card. */
export function shortName(full: string | null | undefined): string {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Player";
  const first = parts[0].slice(0, 30);
  return parts.length > 1 ? `${first} ${parts[parts.length - 1][0].toUpperCase()}` : first;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export const FORMAT_NAME: Record<EventFormat, string> = { americano: "Americano", mexicano: "Mexicano" };

export function scoringText(e: Pick<SocialEvent, "scoring" | "pointsPerMatch" | "minutesPerMatch">): string {
  return e.scoring === "points" ? `${e.pointsPerMatch} points a match` : `${e.minutesPerMatch} minutes a match`;
}

export async function getEvent(id: string): Promise<EventDetail | null> {
  if (!/^\d+$/.test(id)) return null;
  const { data: ev, error } = await supabase.from("events").select("*").eq("id", id).maybeSingle();
  if (error) {
    if (missing(error.code)) throw new NotSwitchedOn();
    throw new Error(error.message);
  }
  if (!ev) return null;
  const [pl, rd, mt] = await Promise.all([
    supabase.from("event_players").select("*").eq("event_id", id).order("id"),
    supabase.from("event_rounds").select("*").eq("event_id", id).order("round"),
    supabase.from("event_matches").select("*").eq("event_id", id).order("round").order("court"),
  ]);
  const err = pl.error ?? rd.error ?? mt.error;
  if (err) throw new Error(err.message);
  const entries = await getScoreEntries("event_score_entries", (mt.data ?? []).map((r) => Number(r.id)));
  const players: EventPlayer[] = (pl.data ?? []).map((r) => ({
    id: String(r.id),
    userId: r.user_id ?? null,
    name: r.name,
    level: r.level == null ? null : Number(r.level),
    status: r.status === "out" ? "out" : "in",
    joinedRound: Number(r.joined_round ?? 0),
  }));
  const matches: EventMatch[] = (mt.data ?? []).map((r) => ({
    id: String(r.id),
    round: Number(r.round),
    court: Number(r.court),
    team1: [String(r.team1_a), String(r.team1_b)],
    team2: [String(r.team2_a), String(r.team2_b)],
    score1: r.score1 == null ? null : Number(r.score1),
    score2: r.score2 == null ? null : Number(r.score2),
    levelState: r.level_state ?? null,
    entries: entries.get(String(r.id)) ?? [],
    startedAt: (rd.data ?? []).find((x) => Number(x.round) === Number(r.round))?.created_at ?? null,
  }));
  const rounds = (rd.data ?? []).map((r) => ({
    round: Number(r.round),
    sittingOut: ((r.sitting_out ?? []) as (number | string)[]).map(String),
    matches: matches.filter((m) => m.round === Number(r.round)),
  }));
  return { event: rowToEvent(ev), players, rounds };
}

type EntryRow = ScoreEntry & { levelChange: number | null };

/** Players' own score entries for these matches, by match id. Empty before
 *  the competitive change (20261207100000) is applied. */
export async function getScoreEntries(tableName: "event_score_entries" | "tournament_score_entries", matchIds: number[]): Promise<Map<string, EntryRow[]>> {
  const out = new Map<string, EntryRow[]>();
  if (matchIds.length === 0) return out;
  const { data, error } = await supabase.from(tableName).select("*").in("match_id", matchIds);
  if (error) return out; // not switched on yet: no entries
  for (const r of data ?? []) {
    const list = out.get(String(r.match_id)) ?? [];
    list.push({
      userId: r.user_id,
      score1: Number(r.score1),
      score2: Number(r.score2),
      levelChange: r.level_change == null ? null : Number(r.level_change),
    });
    out.set(String(r.match_id), list);
  }
  return out;
}

/** One of the four players confirms a competitive court's score (or enters a
 *  different one, which disputes it). */
export async function confirmScore(matchId: string, score1: number, score2: number): Promise<{ ok: true } | { error: string }> {
  const { error } = await supabase.rpc("event_confirm_score", { p_match_id: Number(matchId), p_score1: score1, p_score2: score2 });
  return error ? { error: error.message } : { ok: true };
}

/** The app players on a court, team 1 first (null for a guest). */
export function courtUsers(detail: EventDetail, m: EventMatch): (string | null)[] {
  const user = (pid: string) => detail.players.find((p) => p.id === pid)?.userId ?? null;
  return [...m.team1, ...m.team2].map(user);
}

/** Rounds in the shape the maths uses. */
export function asRounds(detail: EventDetail): Round[] {
  return detail.rounds.map((r) => ({
    sittingOut: r.sittingOut,
    matches: r.matches.map((m) => ({ court: m.court, team1: m.team1, team2: m.team2, score1: m.score1, score2: m.score2 })),
  }));
}

/** The live leaderboard: everyone who has played or is still in. */
export function leaderboard(detail: EventDetail): Standing[] {
  const ids = detail.players.map((p) => p.id);
  return standings(ids, asRounds(detail)).filter((s) => s.played > 0 || detail.players.find((p) => p.id === s.id)?.status === "in");
}

export function currentRound(detail: EventDetail) {
  return detail.rounds.find((r) => r.round === detail.event.currentRound) ?? null;
}

export function roundComplete(detail: EventDetail): boolean {
  const r = currentRound(detail);
  return !r || r.matches.every((m) => m.score1 != null && m.score2 != null);
}

/** Draws the next round from who's in now and saves it. */
export async function startNextRound(detail: EventDetail): Promise<{ ok: true } | { error: string }> {
  const { event } = detail;
  const here = detail.players.filter((p) => p.status === "in").map((p) => p.id);
  if (here.length < 4) return { error: "You need at least 4 players in to start a round." };
  const history = asRounds(detail);
  const seed = Number(event.id) * 1000 + event.currentRound + 1;
  const round =
    event.format === "americano"
      ? nextAmericanoRound(here, event.courts, history, seed)
      : nextMexicanoRound(
          here,
          event.courts,
          history,
          event.mexicanoStart === "level"
            ? { start: "level", levels: new Map(detail.players.map((p) => [p.id, p.level])) }
            : { start: "random" },
          seed,
        );
  const { error } = await supabase.rpc("start_event_round", {
    p_event_id: Number(event.id),
    p_round: event.currentRound + 1,
    p_matches: round.matches.map((m) => ({ court: m.court, team1: m.team1.map(Number), team2: m.team2.map(Number) })),
    p_sitting_out: round.sittingOut.map(Number),
  });
  return error ? { error: error.message } : { ok: true };
}

export async function enterScore(matchId: string, score1: number, score2: number): Promise<{ ok: true } | { error: string }> {
  const { error } = await supabase.rpc("enter_event_score", { p_match_id: Number(matchId), p_score1: score1, p_score2: score2 });
  return error ? { error: error.message } : { ok: true };
}

export type NewEvent = {
  format: EventFormat;
  title: string;
  venueId: string | null;
  venueName: string;
  startsAt: string; // ISO
  courts: number;
  maxPlayers: number;
  scoring: "points" | "time";
  pointsPerMatch: number | null;
  minutesPerMatch: number | null;
  mexicanoStart: "random" | "level" | null;
  playType: PlayType;
  /** Corporate nights only: the company's name and the logo's place in storage. */
  company?: { name: string; logoPath: string | null };
};

export type NewEventPlayer = { userId: string | null; name: string; level: number | null };

export async function createEvent(organiserId: string, e: NewEvent, players: NewEventPlayer[]): Promise<{ id: string } | { error: string }> {
  const { data, error } = await supabase
    .from("events")
    .insert({
      format: e.format,
      title: e.title.trim(),
      organiser_id: organiserId,
      venue_id: e.venueId ? Number(e.venueId) : null,
      venue_name: e.venueName.trim(),
      starts_at: e.startsAt,
      courts: e.courts,
      max_players: e.maxPlayers,
      scoring: e.scoring,
      points_per_match: e.scoring === "points" ? e.pointsPerMatch : null,
      minutes_per_match: e.scoring === "time" ? e.minutesPerMatch : null,
      mexicano_start: e.format === "mexicano" ? e.mexicanoStart ?? "random" : null,
      play_type: e.playType,
      ...(e.company ? { is_corporate: true, company_name: e.company.name.trim(), company_logo_path: e.company.logoPath } : {}),
    })
    .select("id")
    .single();
  if (error || !data) {
    if (missing(error?.code)) return { error: "Social nights aren't switched on yet." };
    if (e.company && /is_corporate|company_/.test(error?.message ?? "")) {
      return { error: "Company nights aren't switched on yet. Switch off Company Event for now." };
    }
    if (e.playType === "competitive" && /play_type/.test(error?.message ?? "")) {
      return { error: "Competitive nights aren't switched on yet. Choose Friendly for now." };
    }
    return { error: error?.message ?? "Couldn't create the event." };
  }
  const id = String(data.id);
  if (players.length > 0) {
    const added = await addPlayers(id, players, 0);
    if ("error" in added) return { error: `The event was created, but the players couldn't be added: ${added.error}` };
  }
  return { id };
}

export async function addPlayers(eventId: string, players: NewEventPlayer[], joinedRound: number): Promise<{ ok: true } | { error: string }> {
  const { error } = await supabase.from("event_players").insert(
    players.map((p) => ({ event_id: Number(eventId), user_id: p.userId, name: p.name.trim().slice(0, 40), level: p.level, joined_round: joinedRound })),
  );
  if (error) return { error: error.code === "23505" ? "That player is already in this event." : error.message };
  return { ok: true };
}

/** Drop-out (between rounds) or back in. */
export async function setPlayerIn(playerId: string, isIn: boolean, round: number): Promise<{ ok: true } | { error: string }> {
  const { error } = await supabase
    .from("event_players")
    .update(isIn ? { status: "in", left_round: null } : { status: "out", left_round: round })
    .eq("id", Number(playerId));
  return error ? { error: error.message } : { ok: true };
}

export async function setEventStatus(eventId: string, status: "finished" | "cancelled"): Promise<{ ok: true } | { error: string }> {
  const { error } = await supabase.from("events").update({ status }).eq("id", Number(eventId));
  return error ? { error: error.message } : { ok: true };
}

export type EventSummary = SocialEvent & { role: "organiser" | "player" };

/** Events someone organised or played in, newest first. */
export async function getEventsFor(userId: string): Promise<EventSummary[]> {
  const [own, played] = await Promise.all([
    supabase.from("events").select("*").eq("organiser_id", userId),
    supabase.from("event_players").select("event_id").eq("user_id", userId),
  ]);
  if (own.error) {
    if (missing(own.error.code)) throw new NotSwitchedOn();
    throw new Error(own.error.message);
  }
  if (played.error) throw new Error(played.error.message);
  const ownIds = new Set((own.data ?? []).map((r) => String(r.id)));
  const otherIds = (played.data ?? []).map((r) => String(r.event_id)).filter((id) => !ownIds.has(id));
  let others: SocialEvent[] = [];
  if (otherIds.length > 0) {
    const { data, error } = await supabase.from("events").select("*").in("id", otherIds.map(Number));
    if (error) throw new Error(error.message);
    others = (data ?? []).map(rowToEvent);
  }
  return [
    ...(own.data ?? []).map((r) => ({ ...rowToEvent(r), role: "organiser" as const })),
    ...others.map((e) => ({ ...e, role: "player" as const })),
  ].sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}
