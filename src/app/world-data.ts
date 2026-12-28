// The competitions and nights anyone can join: upcoming social nights and
// tournaments open or under way, for Home, Discover and Compete. Leagues and
// ladders are friend groups, so only the player's own appear
// (getMyCompetitions in leagues.ts).
//
// Every read copes with a table that isn't there yet (a database change not
// applied): it answers an empty list, so Home never breaks because of it.

import { supabase } from "@/lib/supabaseClient";
import { rowToEvent } from "./events";
import { rowToTournament, type Tournament } from "./tournaments";

export type NightSummary = {
  id: string;
  title: string;
  format: string; // "Americano"
  venueName: string;
  startsAt: string;
  courts: number;
  maxPlayers: number;
  playersIn: number;
  status: "open" | "live" | "finished" | "cancelled";
  round: number;
  competitive: boolean;
  company: string | null;
};

const DAY = 86_400_000;

const FORMAT_NAME: Record<string, string> = { americano: "Americano", mexicano: "Mexicano" };

/** Nights that are open or live, from earlier today on, soonest first. */
export async function getUpcomingNights(now = new Date(), limit = 12): Promise<NightSummary[]> {
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .in("status", ["open", "live"])
    .gte("starts_at", new Date(now.getTime() - DAY / 2).toISOString())
    .order("starts_at")
    .limit(limit);
  if (error || !data || data.length === 0) return [];
  const ids = data.map((r) => Number(r.id));
  const counts = new Map<string, number>();
  const pl = await supabase.from("event_players").select("event_id,status").in("event_id", ids);
  for (const r of pl.data ?? []) {
    if (r.status === "out") continue;
    const k = String(r.event_id);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return data.map((r) => {
    const e = rowToEvent(r);
    return {
      id: e.id,
      title: e.title,
      format: FORMAT_NAME[e.format] ?? e.format,
      venueName: e.venueName,
      startsAt: e.startsAt,
      courts: e.courts,
      maxPlayers: e.maxPlayers,
      playersIn: counts.get(e.id) ?? 0,
      status: e.status,
      round: e.currentRound,
      competitive: e.playType === "competitive",
      company: e.company?.name ?? null,
    };
  });
}

export type TournamentSummary = Tournament & { pairsIn: number };

/** Tournaments taking entries or being played, from yesterday on. */
export async function getActiveTournaments(now = new Date(), limit = 8): Promise<TournamentSummary[]> {
  const { data, error } = await supabase
    .from("tournaments")
    .select("*")
    .in("status", ["entry", "groups", "knockout"])
    .gte("starts_at", new Date(now.getTime() - DAY).toISOString())
    .order("starts_at")
    .limit(limit);
  if (error || !data || data.length === 0) return [];
  const ids = data.map((r) => Number(r.id));
  const counts = new Map<string, number>();
  const en = await supabase.from("tournament_entries").select("tournament_id,status").in("tournament_id", ids);
  for (const r of en.data ?? []) {
    if (r.status !== "in") continue;
    const k = String(r.tournament_id);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return data.map((r) => {
    const t = rowToTournament(r);
    return { ...t, pairsIn: counts.get(t.id) ?? 0 };
  });
}
