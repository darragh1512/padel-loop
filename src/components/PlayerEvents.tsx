"use client";

// A player's social nights (Americano and Mexicano), on their profile: their
// place and points in each finished night. Hidden until social nights are
// switched on, and when they haven't played one.

import { useEffect, useState } from "react";
import Link from "next/link";
import Icon from "@/components/ios/Icon";
import { gameWhen } from "@/lib/when";
import { FORMAT_NAME, getEvent, getEventsFor, leaderboard, type EventSummary } from "@/app/events";

type Row = EventSummary & { place: number | null; points: number | null };

export default function PlayerEvents({ playerId }: { playerId: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const events = (await getEventsFor(playerId)).filter((e) => e.status !== "cancelled").slice(0, 5);
        const withPlace = await Promise.all(
          events.map(async (e): Promise<Row> => {
            if (e.status !== "finished") return { ...e, place: null, points: null };
            const detail = await getEvent(e.id).catch(() => null);
            const me = detail?.players.find((p) => p.userId === playerId);
            const row = detail && me ? leaderboard(detail).find((r) => r.id === me.id) : null;
            return { ...e, place: row?.rank ?? null, points: row?.pointsFor ?? null };
          }),
        );
        if (live) setRows(withPlace);
      } catch {
        if (live) setRows([]); // not switched on yet, or couldn't load: say nothing
      }
    })();
    return () => {
      live = false;
    };
  }, [playerId]);

  if (!rows || rows.length === 0) return null;
  return (
    <section style={{ marginTop: 18 }}>
      <div className="ios-sect">
        <h2 className="ios-t3">Social Nights</h2>
      </div>
      <div className="ios-list">
        {rows.map((e) => (
          <Link key={e.id} href={`/events/${e.id}`} className="ios-row ios-link" style={{ padding: "9px 16px", gap: 10 }}>
            <div className="ios-grow" style={{ minWidth: 0 }}>
              <div className="ios-bd ios-clip">{e.title}</div>
              <div className="ios-fn ios-sec ios-clip">
                {FORMAT_NAME[e.format]}, {gameWhen(e.startsAt)}, {e.venueName}
              </div>
            </div>
            {e.place != null ? (
              <div className="ios-sh ios-md" style={{ textAlign: "right" }}>
                {ordinal(e.place)}
                <div className="ios-fn ios-sec">{e.points} pts</div>
              </div>
            ) : (
              <div className="ios-fn ios-sec">{e.status === "live" ? "On now" : "Coming up"}</div>
            )}
            <span className="ios-chev">
              <Icon name="chevron-right" size={13} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
}
