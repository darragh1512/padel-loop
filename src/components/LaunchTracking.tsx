"use client";

// Two things for the launch numbers, once each time the app opens:
//   1. Link this phone's events to the signed-in account (by account id only),
//      so a player who logs in on a new phone isn't counted as a stranger.
//   2. Send "game_played" for each game the player was in that has now
//      happened and wasn't cancelled, once per game. A game is an event in
//      time rather than a tap, so this is the moment the app can notice it.
// No names, clubs, emails or anything typed is sent: only ids and counts.

import { useEffect } from "react";
import { capture, identify } from "@/lib/analytics";
import { supabase } from "@/lib/supabaseClient";
import { getSignedInUser } from "@/lib/session";

const REPORTED_KEY = "padel-loop:played-reported";
const LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000; // only recent games, so a returning player isn't flooded

export default function LaunchTracking() {
  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await getSignedInUser();
      const uid = data.user?.id;
      if (!uid || !active) return;
      identify(uid);

      let reported: string[] = [];
      try {
        reported = JSON.parse(localStorage.getItem(REPORTED_KEY) ?? "[]");
      } catch {}
      const seen = new Set(reported);

      const { data: mine } = await supabase.from("game_players").select("game_id").eq("user_id", uid);
      const ids = (mine ?? []).map((r) => String(r.game_id)).filter((id) => !seen.has(id));
      if (ids.length === 0) return;
      const now = Date.now();
      const { data: games } = await supabase
        .from("games")
        .select("id, game_time, status, max_players, guest_count")
        .in("id", ids.slice(0, 100))
        .lt("game_time", new Date(now).toISOString())
        .gte("game_time", new Date(now - LOOKBACK_MS).toISOString());
      if (!active) return;
      for (const g of games ?? []) {
        if (String(g.status ?? "").toLowerCase() === "cancelled") continue;
        capture("game_played", { game_id: String(g.id), size: g.max_players as number, had_guests: (g.guest_count ?? 0) > 0 });
        seen.add(String(g.id));
      }
      try {
        localStorage.setItem(REPORTED_KEY, JSON.stringify([...seen].slice(-500)));
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, []);

  return null;
}
