// "People you've played with": players who shared a game with you (one that
// has already happened and wasn't cancelled) but aren't connected with you yet.
// Most games together first. Blocked players and yourself are never suggested.
//
// Reads only what the app already stores; nothing new is saved.

import { supabase } from "@/lib/supabaseClient";
import { getBlockedIds } from "./blocks";
import type { ConnectionProfile } from "./connections";

export type PlayedWithSuggestion = ConnectionProfile & { gamesTogether: number };

const chunks = <T,>(items: T[], size = 100): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));

export async function getPlayedWithSuggestions(userId: string, limit = 8): Promise<PlayedWithSuggestion[]> {
  // 1. Games I've been in.
  const { data: mine, error } = await supabase.from("game_players").select("game_id").eq("user_id", userId);
  if (error) throw new Error(error.message);
  const myGameIds = [...new Set((mine ?? []).map((r) => String(r.game_id)))];
  if (myGameIds.length === 0) return [];

  // 2. Of those, the ones that have happened and weren't cancelled.
  const now = new Date().toISOString();
  const pastGames = (
    await Promise.all(
      chunks(myGameIds).map((ids) => supabase.from("games").select("id, status").in("id", ids).lt("game_time", now)),
    )
  ).flatMap((r) => {
    if (r.error) throw new Error(r.error.message);
    return r.data ?? [];
  });
  const played = pastGames.filter((g) => (g.status ?? "").trim().toLowerCase() !== "cancelled").map((g) => String(g.id));
  if (played.length === 0) return [];

  // 3. Everyone else in those games, counted.
  const together = new Map<string, number>();
  for (const ids of chunks(played)) {
    const { data, error: rosterError } = await supabase.from("game_players").select("game_id, user_id").in("game_id", ids);
    if (rosterError) throw new Error(rosterError.message);
    for (const r of data ?? []) {
      const other = r.user_id as string;
      if (other !== userId) together.set(other, (together.get(other) ?? 0) + 1);
    }
  }
  if (together.size === 0) return [];

  // 4. Leave out anyone already connected (either way round) or blocked.
  const [{ data: links, error: linkError }, blocked] = await Promise.all([
    supabase
      .from("connections")
      .select("requester_id, addressee_id")
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
    getBlockedIds(userId),
  ]);
  if (linkError) throw new Error(linkError.message);
  const connected = new Set((links ?? []).flatMap((l) => [l.requester_id as string, l.addressee_id as string]));
  const candidates = [...together.entries()]
    .filter(([id]) => !connected.has(id) && !blocked.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
  if (candidates.length === 0) return [];

  // 5. Their names and pictures. Anyone whose profile has gone is skipped.
  const { data: profiles, error: profileError } = await supabase
    .from("profiles")
    .select("*") // every column, so the level shows once that change is applied
    .in("id", candidates.map(([id]) => id));
  if (profileError) throw new Error(profileError.message);
  const byId = new Map((profiles ?? []).map((p) => [p.id as string, p]));
  return candidates.flatMap(([id, gamesTogether]) => {
    const p = byId.get(id);
    if (!p) return [];
    return [{
      id,
      name: (p.name as string | null) ?? null,
      skill_level: (p.skill_level as string | null) ?? null,
      level: (p.level as number | string | null | undefined) ?? null,
      home_club: (p.home_club as string | null) ?? null,
      avatar_url: (p.avatar_url as string | null) ?? null,
      gamesTogether,
    }];
  });
}
